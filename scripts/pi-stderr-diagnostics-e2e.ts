import assert from "node:assert/strict";
import { chmod, mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { AGENT_PROVIDERS } from "@openbot/contracts/ipc";
import { sourceText } from "@openbot/i18n/source";
import { teeLogLines } from "@openbot/logging";
import { Effect } from "effect";
import type { AgentBrowserHost } from "../src/backend/agent/turn-lifecycle";
import { installFakeAgent, waitForProvider } from "./provider-fakes/host";

const OUT = resolve(import.meta.dirname, "../.openbot-build/pi-stderr-diagnostics-e2e");
const HARMLESS = "[omlx] could not reach http://127.0.0.1:8000/v1: fetch failed, the model list is empty";
const TURN_CRASH = "TypeError: the fake extension crashed";
const START_CRASH = "Error: the fake start crashed with key";
const SOURCE_FRAME = `1 | (async function (exports, require) { "use strict";Object.defineProperty(exports, "__esModule", { value: true });exports.default = _default;async function _default() {setTimeout(() => {throw new Error("x");}, 0);}
                                                                                                    ^`;
const KEY = `sk-proj-${"a1B2c3D4".repeat(6)}`;

const root = await mkdtemp(join(tmpdir(), "openbot-pi-stderr-"));
const home = join(root, "home");
const piDirectory = join(root, "pi-agent");
await mkdir(home, { recursive: true });
await mkdir(piDirectory, { recursive: true });
process.env.HOME = home;
process.env.PI_CODING_AGENT_DIR = piDirectory;

const fake = join(root, "bin", "fake-pi");
await installFakeAgent(fake, "pi-empty-answer", { FAKE_DIR: root });

async function wrapper(name: string, atRpcStart: string): Promise<string> {
  const path = join(root, "bin", name);
  await writeFile(path, `#!/bin/sh\ncase "$*" in *rpc*) ${atRpcStart};; esac\nexec "${fake}" "$@"\n`);
  await chmod(path, 0o755);
  return path;
}

const { AgentService } = await import("../src/backend/agent-service");
const { AgentStore } = await import("../src/backend/agent-store");
const { runCauseEffect } = await import("../src/backend/effect-boundary");
const { MailboxStore } = await import("../src/backend/mailbox-store");
const { OpenBotDatabase } = await import("../src/backend/openbot-database");

const unused = () => Effect.die(new Error("Not used by this check."));
const browser: AgentBrowserHost = {
  listTabs: () => [],
  toolCanUseTab: () => false,
  beginTakeover: unused,
  endTakeover: () => {},
  userControlTabFor: () => null,
  awaitUserControlRelease: unused,
  resolveUploadTarget: unused,
  handleDynamicTool: unused,
  onChanged: () => () => {},
  onControlChanged: () => () => {},
  onDocumentChanged: () => () => {},
  clearControls: () => {},
  endControl: () => {},
  close: () => Effect.void,
  clearAgentSession: () => Effect.void,
  shareTab: () => undefined,
  unshareThread: () => undefined,
  agentTab: () => null,
};

function openService(name: string, executable: string) {
  process.env.OPENBOT_PI_PATH = executable;
  const userData = join(root, name);
  const database = new OpenBotDatabase(userData);
  const store = new AgentStore(userData, home, database);
  const agents = new AgentService({
    store,
    mailbox: new MailboxStore(userData, store.sharedRoot, store.database),
    browser,
    preferredProvider: "pi",
    offProviders: AGENT_PROVIDERS.filter((provider) => provider !== "pi"),
    cacheExpiryCompaction: () => false,
  });
  const errors: { code: string; agentId: string | null; message: string }[] = [];
  agents.on("event", (event) => {
    if (event.type === "error")
      errors.push({ code: event.code, agentId: event.agentId ?? null, message: event.message });
  });
  return {
    agents,
    errors,
    pi: () => {
      const row = agents.getStatus().providers?.find((provider) => provider.id === "pi");
      return { state: row?.state ?? null, message: row?.message ?? null, lastError: row?.lastError ?? null };
    },
    close: async () => {
      await runCauseEffect(agents.stop()).catch(() => {});
      database.close();
    },
  };
}

const report: { passed: boolean; error?: string; [step: string]: unknown } = { passed: false };
const logLines: string[] = [];
const stopTee = teeLogLines(["provider-stderr", "provider-runtime"], (line) => logLines.push(line));
let service: ReturnType<typeof openService> | null = null;

try {
  service = openService("noisy", await wrapper("noisy-pi", `echo "${HARMLESS}" >&2`));
  const { agents, errors, pi } = service;
  await runCauseEffect(agents.initialize());
  const agent = await runCauseEffect(
    agents.createAgent({
      name: "Noisy",
      description: "Checks the error output of a Pi extension.",
      avatarSeed: "noisy",
      avatarHue: null,
      initialMessage: "First message.",
      provider: "pi",
      model: "openrouter/fake/empty",
    }),
  );
  const settled = (text: string) =>
    waitForProvider(`the message "${text}" to settle`, () => {
      const found = agents.listQueue(agent.id).deliveries.find((delivery) => delivery.text === text);
      return found && ["completed", "failed", "interrupted", "cancelled"].includes(found.status) ? found.status : null;
    });
  report.harmless = { turn: await settled("First message."), pi: pi(), errors: [...errors] };
  assert.deepEqual(
    report.harmless,
    { turn: "completed", pi: { state: "available", message: null, lastError: null }, errors: [] },
    "a harmless extension line is not a Pi error",
  );
  assert.ok(
    logLines.some((line) => line.includes("Pi logged a diagnostic.") && line.includes(HARMLESS)),
    "the log keeps the extension line",
  );

  await runCauseEffect(agents.sendMessage({ agentId: agent.id, text: "CRASH-TURN" }));
  const crashTurn = await settled("CRASH-TURN");
  report.crashedTurn = { turn: crashTurn, errors: [...errors] };
  assert.equal(crashTurn, "failed");
  assert.deepEqual(
    errors.filter((error) => error.agentId === null),
    [{ code: "pi_diagnostic", agentId: null, message: `Pi process closed (1). ${TURN_CRASH}` }],
    "a crash shows its reason one time, not the earlier harmless line",
  );
  assert.ok(
    errors.some(
      (error) => error.agentId === agent.id && error.message === sourceText("error.provider.piThreadStopped"),
    ),
    "the chat still says that Pi stopped",
  );
  await service.close();

  const plainCrash = `${START_CRASH} ${KEY}\n${HARMLESS}\n`;
  const framedCrash = `${HARMLESS}\n${SOURCE_FRAME}\n${START_CRASH} ${KEY}\n      at <anonymous> (extension.ts:1:346)\n\nBun v1.4.4 (Linux x64)\n`;
  const inspectedCrash = `${START_CRASH} ${KEY}\n    at extension.ts:1:1 {\n  status: 401,\n  error: {\n    type: "auth"\n  }\n}\n`;
  for (const [name, crash] of [
    ["crashedStart", plainCrash],
    ["crashedStartWithSourceFrame", framedCrash],
    ["crashedStartWithErrorProperties", inspectedCrash],
  ] as const) {
    const crashFile = join(root, `${name}.txt`);
    await writeFile(crashFile, crash);
    service = openService(name, await wrapper(name, `cat "${crashFile}" >&2; exit 1`));
    await runCauseEffect(service.agents.initialize());
    report[name] = { pi: service.pi(), errors: service.errors };
    assert.equal(service.pi().state, "error");
    for (const text of [
      service.pi().message,
      service.pi().lastError,
      ...service.errors.map((error) => error.message),
    ]) {
      assert.ok(text, "a Pi that does not start has an error text");
      assert.ok(text.includes(START_CRASH), `a Pi that does not start gives the reason: ${text}`);
      assert.ok(!text.includes(KEY), "the reason does not show a key");
    }
    await service.close();
  }
  assert.ok(!logLines.some((line) => line.includes(KEY)), "the log does not hold a key");

  report.passed = true;
} catch (error) {
  report.error = error instanceof Error ? error.message : String(error);
  process.exitCode = 1;
} finally {
  stopTee();
  await service?.close().catch(() => {});
  await mkdir(OUT, { recursive: true });
  await writeFile(join(OUT, "report.json"), `${JSON.stringify(report, null, 2)}\n`);
  await rm(root, { recursive: true, force: true });
}
process.stdout.write(`${JSON.stringify(report, null, 2)}\n`);
process.exit(process.exitCode ?? 0);
