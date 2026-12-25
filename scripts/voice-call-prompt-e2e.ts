import { mkdirSync, writeFileSync } from "node:fs";
import { chmod, mkdtemp, rm, writeFile } from "node:fs/promises";
import { createServer } from "node:http";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { AGENT_PROVIDERS, type TeamMemberSummary } from "@openbot/contracts/ipc";
import { isDynamicRecord, isString } from "@openbot/contracts/runtime-values";
import {
  SPOKEN_MESSAGE_CAPABILITY,
  SPOKEN_MESSAGE_INTERRUPT_CAPABILITY,
  SPOKEN_MESSAGE_ROUTES,
} from "@openbot/contracts/team-protocol/spoken-message-v1";
import { TEAM_CAPABILITIES_HEADER, TEAM_PROTOCOL_VERSION_HEADER } from "@openbot/contracts/team-protocol/v1";
import { TEAM_PROTOCOL_V10 } from "@openbot/contracts/team-protocol/v10";
import { Effect } from "effect";
import type { AgentBrowserHost } from "../src/backend/agent/turn-lifecycle";
import { HttpError } from "../src/main/team-api/http-error";
import type { TeamApiRequestContext } from "../src/main/team-api/request-context";
import { readJsonl, waitForProvider } from "./provider-fakes/host";

const OUT = resolve(import.meta.dirname, "../.openbot-build/voice-call-prompt-e2e");
const CALL_NOTE = "This message comes from a voice call. The user's app reads your answer aloud word for word.";
const INTERRUPTED_NOTE = "The user interrupted your previous spoken answer. They heard only this part of it:";
const HEARD = "The plan for tomorrow has three parts. First, the team meets at nine.";
const root = await mkdtemp(join(tmpdir(), "openbot-voice-call-prompt-"));
const home = join(root, "home");
const log = join(root, "agent.jsonl");
const executable = join(root, "bin", "opencode");

process.env.HOME = home;
process.env.XDG_CONFIG_HOME = join(home, ".config");
process.env.XDG_DATA_HOME = join(home, ".local/share");
process.env.XDG_CACHE_HOME = join(home, ".cache");
process.env.XDG_STATE_HOME = join(home, ".local/state");
mkdirSync(home, { recursive: true });

const { AgentService } = await import("../src/backend/agent-service");
const { AgentStore } = await import("../src/backend/agent-store");
const { runCauseEffect } = await import("../src/backend/effect-boundary");
const { MailboxStore } = await import("../src/backend/mailbox-store");
const { OpenBotDatabase } = await import("../src/backend/openbot-database");
const { routeSpokenMessage } = await import("../src/main/team-api/route-spoken-message");

interface LogEntry {
  event: string;
  text?: string;
}

interface Step {
  name: string;
  passed: boolean;
  status?: number;
  text: string | null;
}

const report: { passed: boolean; steps: Step[]; error?: string } = { passed: false, steps: [] };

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

const member: TeamMemberSummary = {
  id: "member-ada",
  username: "ada",
  email: "ada@example.com",
  name: "Ada",
  role: "owner",
  createdAt: new Date(0).toISOString(),
  disabled: false,
};

mkdirSync(join(root, "bin"), { recursive: true });
await writeFile(
  executable,
  [
    "#!/bin/sh",
    'if [ "$1" = "--version" ]; then echo 2.3.0; exit 0; fi',
    `export FAKE_LOG=${JSON.stringify(log)}`,
    `exec "${process.execPath}" "${resolve(import.meta.dirname, "provider-fakes/agents/opencode-steer.ts")}" "$@"`,
    "",
  ].join("\n"),
);
await chmod(executable, 0o755);
process.env.OPENBOT_OPENCODE_PATH = executable;

const database = new OpenBotDatabase(join(root, "user-data"));
const store = new AgentStore(join(root, "user-data"), home, database);
const mailbox = new MailboxStore(join(root, "user-data"), store.sharedRoot, store.database);
const agents = new AgentService({
  store,
  mailbox,
  browser,
  requestTimeoutMs: 5_000,
  preferredProvider: "opencode",
  offProviders: AGENT_PROVIDERS.filter((provider) => provider !== "opencode"),
  busyMessageMode: () => "steer",
});

const server = createServer((request, response) => {
  const reply = (status: number, value: object | null) => {
    response.writeHead(status, { "content-type": "application/json" });
    response.end(JSON.stringify(value));
    return "handled" as const;
  };
  const context: TeamApiRequestContext = {
    request,
    response,
    method: request.method ?? "GET",
    url: new URL(request.url ?? "/", "http://127.0.0.1"),
    protocol: TEAM_PROTOCOL_V10,
    capabilities: new Set([SPOKEN_MESSAGE_CAPABILITY, SPOKEN_MESSAGE_INTERRUPT_CAPABILITY]),
    member,
    token: "token",
    sessionId: "session",
    sessionExpiresAt: new Date(Date.now() + 3_600_000).toISOString(),
    fromChrome: false,
    sentMessage: () => {},
    agentLevel: () => "manage",
    json: reply,
    empty: (status) => reply(status, null),
  };
  routeSpokenMessage(context, agents, undefined, new Set())
    .then((outcome) => {
      if (outcome === "unmatched") reply(404, { error: "Not found." });
    })
    .catch((error: unknown) =>
      reply(error instanceof HttpError ? error.status : 500, {
        error: error instanceof Error ? error.message : String(error),
      }),
    );
});
await new Promise<void>((listening) => server.listen(0, "127.0.0.1", listening));
const address = server.address();
const base = `http://127.0.0.1:${address && typeof address !== "string" ? address.port : 0}`;

async function speak(body: Record<string, string>): Promise<number> {
  const response = await fetch(`${base}${SPOKEN_MESSAGE_ROUTES.send}`, {
    method: "POST",
    headers: {
      "content-type": "application/json",
      [TEAM_PROTOCOL_VERSION_HEADER]: String(TEAM_PROTOCOL_V10),
      [TEAM_CAPABILITIES_HEADER]: [SPOKEN_MESSAGE_CAPABILITY, SPOKEN_MESSAGE_INTERRUPT_CAPABILITY].join(","),
    },
    body: JSON.stringify(body),
  });
  const answer = await response.json();
  if (response.status !== 202)
    throw new Error(
      `The spoken message was refused (${response.status}): ${isDynamicRecord(answer) && isString(answer.error) ? answer.error : ""}`,
    );
  return response.status;
}

const entries = () => readJsonl<LogEntry>(log);
const loggedWith = async (event: string, text: string) =>
  (await entries()).find((entry) => entry.event === event && (entry.text ?? "").includes(text))?.text ?? null;
const idle = (agentId: string) =>
  !agents.listQueue(agentId).deliveries.some((delivery) => ["queued", "starting", "running"].includes(delivery.status));

function record(step: Step): void {
  report.steps.push(step);
  if (!step.passed) throw new Error(`Step failed: ${step.name}\n${step.text ?? "(no prompt)"}`);
}

try {
  await runCauseEffect(agents.initialize());
  const agent = await runCauseEffect(
    agents.createAgent({
      name: "Voice call",
      description: "Checks the notes that a spoken message of a voice call adds to the prompt.",
      avatarSeed: "voice-call-prompt",
      avatarHue: null,
      initialMessage: "Hello.",
    }),
  );
  await waitForProvider("the first turn to end", async () => (await loggedWith("prompt", "Hello.")) && idle(agent.id));

  await runCauseEffect(agents.sendMessage({ agentId: agent.id, text: "Typed question." }));
  const typed = await waitForProvider("the typed turn", () => loggedWith("prompt", "Typed question."));
  await waitForProvider("the typed turn to end", async () => idle(agent.id));
  record({
    name: "a typed message gets no voice call note",
    passed: !typed.includes(CALL_NOTE) && !typed.includes(INTERRUPTED_NOTE),
    text: typed,
  });

  const spokenStatus = await speak({ agentId: agent.id, text: "What is the plan for tomorrow?" });
  const spoken = await waitForProvider("the spoken turn", () => loggedWith("prompt", "What is the plan for tomorrow?"));
  await waitForProvider("the spoken turn to end", async () => idle(agent.id));
  record({
    name: "a spoken message in a new turn gets the voice call note and no interruption note",
    passed:
      spoken.includes(CALL_NOTE) &&
      spoken.includes("one to three short spoken sentences. Never use tables, links, lists, code or Markdown.") &&
      !spoken.includes(INTERRUPTED_NOTE) &&
      spoken.indexOf(CALL_NOTE) < spoken.indexOf("What is the plan for tomorrow?"),
    status: spokenStatus,
    text: spoken,
  });

  const interruptedStatus = await speak({
    agentId: agent.id,
    text: "Wait, who comes to the meeting?",
    interruptedReplyHeard: HEARD,
  });
  const interrupted = await waitForProvider("the interrupted turn", () =>
    loggedWith("prompt", "Wait, who comes to the meeting?"),
  );
  await waitForProvider("the interrupted turn to end", async () => idle(agent.id));
  record({
    name: "a spoken message after an interruption gets the part that the user heard",
    passed:
      interrupted.includes(CALL_NOTE) &&
      interrupted.includes(INTERRUPTED_NOTE) &&
      interrupted.includes(HEARD) &&
      interrupted.includes("Do not repeat it. If the rest matters, say it in one short sentence."),
    status: interruptedStatus,
    text: interrupted,
  });

  await runCauseEffect(agents.sendMessage({ agentId: agent.id, text: "work" }));
  await waitForProvider("the long turn to start", async () =>
    (await entries()).some((entry) => entry.event === "prompt" && /(^|>)work$/u.test(entry.text ?? "")),
  );
  const steerStatus = await speak({
    agentId: agent.id,
    text: "Stop there, what comes next?",
    interruptedReplyHeard: HEARD,
  });
  const steered = await waitForProvider("the spoken steer", () =>
    loggedWith("steering", "Stop there, what comes next?"),
  );
  await waitForProvider("the steered turn to end", async () => idle(agent.id));
  record({
    name: "a spoken message that steers a running turn gets both notes",
    passed: steered.includes(CALL_NOTE) && steered.includes(INTERRUPTED_NOTE) && steered.includes(HEARD),
    status: steerStatus,
    text: steered,
  });

  report.passed = true;
} catch (error) {
  report.error = error instanceof Error ? (error.stack ?? error.message) : String(error);
  process.exitCode = 1;
} finally {
  server.close();
  await runCauseEffect(agents.stop()).catch(() => {});
  database.close();
  mkdirSync(OUT, { recursive: true });
  writeFileSync(join(OUT, "report.json"), `${JSON.stringify(report, null, 2)}\n`);
  await rm(root, { recursive: true, force: true });
  process.stdout.write(`${JSON.stringify(report, null, 2)}\n`);
}
