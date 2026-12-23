import assert from "node:assert/strict";
import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { type DynamicRecord, isDynamicRecord, isValueArray } from "@openbot/contracts/runtime-values";
import { Effect } from "effect";
import { runUserComputerTool } from "../src/backend/agent/client-computer-tools";
import { searchSettingLinks } from "../src/backend/agent/setting-links";
import { RemoteComputerUse } from "../src/main/client-computer-use";
import { CuaDriverDaemonClient } from "../src/main/cua-driver-daemon-client";
import { CuaDriverRuntime } from "../src/main/cua-driver-runtime";

const OUT = resolve(import.meta.dirname, "../.openbot-build/computer-use-browser-setup");
const AGENT_ID = "agent-ada";
const DRIVER_HINT =
  "The driver could not prove this page belongs to that window, so it did nothing. Bind again with get_browser_state, using the browser's main window and pid, not a helper.";
const TURN_ON = "chrome://inspect/#remote-debugging";
const TAB_LEFT = "can still be open in that window";
const FIND_PROMPT = "Call list_windows with the same pid";
const PROMPT_CLOSED = "closed its pending connection and the prompt";
const PROMPT_OPEN = "closed its pending connection, but the prompt can still be open";
const PROFILE_SWITCH = "Use signed-in browser profiles";
const OLD_VERSION = "is older than version 0.93.0";
const NO_GRANT =
  "existing-profile attachment in standard mode requires --grant existing-profile or an embedding authorization host; bounded mode requires a matching manifest.";
const START_AGAIN =
  " The running driver was started without the grant, and a grant cannot be added to it: the person who owns this computer can stop it (cua-driver stop) and start it again with the grant, for example by adding --grant existing-profile to the cua-driver mcp command in the MCP client configuration";
const SETTING_SEARCHES = [
  "signed-in browser profiles",
  "enable signed-in profiles Computer Use",
  "existing Chrome profile",
  "launch_grant_required",
];
const UNANSWERED =
  'the browser\'s "Allow remote debugging?" prompt was not answered within 120 s; the driver closed its pending connection and the prompt, and changed nothing else';

type Expected = "turn-on" | "turn-on-and-tab" | "find-prompt" | "find-prompt-and-tab" | "profile-access" | "driver";

interface RefusalCase {
  code: string;
  message: string;
  detail?: DynamicRecord;
  expected: Expected;
}

const effects = (opened: boolean | string, closed: boolean): DynamicRecord => ({
  setup_side_effects: { opened_setup_page: opened, closed_setup_page: closed, enabled_remote_debugging: false },
});

const unanswered = (prompt: DynamicRecord): DynamicRecord => ({
  reason: "browser_consent_unanswered",
  waited_for_person_ms: 120_000,
  driver_cause: null,
  abandoned_consent_prompt: prompt,
});

const CASES: Record<string, RefusalCase> = {
  windowsTabStrip: {
    code: "browser_wrong_target_refused",
    message: "the native tab strip did not expose one exact structural new-tab action",
    detail: effects(false, false),
    expected: "turn-on",
  },
  macTruncatedWalk: {
    code: "browser_wrong_target_refused",
    message: "Google Chrome's accessibility walk stayed truncated after New Tab",
    detail: effects("unknown", false),
    expected: "turn-on-and-tab",
  },
  macNoCloseButton: {
    code: "browser_wrong_target_refused",
    message: "the newly created Google Chrome tab has no exact Close button",
    detail: effects("unknown", false),
    expected: "turn-on-and-tab",
  },
  macAddressField: {
    code: "browser_wrong_target_refused",
    message: "Google Chrome's exact address field did not retain the fixed setup URL",
    detail: effects(true, true),
    expected: "turn-on",
  },
  macNoNewTabButton: {
    code: "browser_wrong_target_refused",
    message: "the approved Google Chrome window has no exact New Tab button",
    expected: "turn-on",
  },
  otherWindow: {
    code: "browser_wrong_target_refused",
    message: "window 7 does not belong to pid 42",
    expected: "driver",
  },
  noGrant: {
    code: "browser_consent_required",
    message: `${NO_GRANT}${START_AGAIN}`,
    detail: { reason: "launch_grant_required", launch_grant: "existing-profile", permission_mode: "standard" },
    expected: "profile-access",
  },
  promptOnOtherWindow: {
    code: "browser_consent_required",
    message: UNANSWERED,
    detail: unanswered({ closed: false }),
    expected: "find-prompt",
  },
  promptCloseFailed: {
    code: "browser_consent_required",
    message: UNANSWERED,
    detail: unanswered({ closed: false, error: { code: "browser_wrong_target_refused", message: "it remained" } }),
    expected: "find-prompt",
  },
  promptAfterFirstSetup: {
    code: "browser_consent_required",
    message: UNANSWERED,
    detail: { ...effects(true, true), cause: { ...effects(true, false), cause: unanswered({ closed: false }) } },
    expected: "find-prompt",
  },
  promptAndTabAfterFirstSetup: {
    code: "browser_consent_required",
    message: UNANSWERED,
    detail: { ...effects(true, false), cause: { ...effects(true, false), cause: unanswered({ closed: false }) } },
    expected: "find-prompt-and-tab",
  },
  promptClosed: {
    code: "browser_consent_required",
    message: UNANSWERED,
    detail: unanswered({ closed: true }),
    expected: "driver",
  },
  promptDeclined: {
    code: "browser_consent_revoked",
    message: "the remote-debugging prompt was cancelled or dismissed",
    detail: { reason: "browser_consent_declined", abandoned_consent_prompt: { closed: false } },
    expected: "driver",
  },
};

function driverResult({ code, message, detail }: RefusalCase): DynamicRecord {
  return {
    content: [{ type: "text", text: `refused (${code}): ${message}\nNext: ${DRIVER_HINT}` }],
    structuredContent: {
      status: "refused",
      refusal: detail ? { code, message, detail } : { code, message },
      hint: DRIVER_HINT,
      next_call: { tool: "get_browser_state", arguments: { pid: 42, window_id: 7 } },
    },
  };
}

const FAKE_DRIVER = `
const { createServer } = require("node:net");
const { rmSync } = require("node:fs");
const results = ${JSON.stringify(Object.fromEntries(Object.entries(CASES).map(([name, item]) => [name, driverResult(item)])))};
const socketPath = process.argv[process.argv.indexOf("--socket") + 1];
rmSync(socketPath, { force: true });
const answer = (request) => {
  if (request.method === "list") return { ok: true, result: { tools: [] } };
  const result = request.name === "browser_prepare" ? results[request.args.fake] : null;
  return { ok: true, result: result ?? { content: [{ type: "text", text: "ok" }] } };
};
const server = createServer((socket) => {
  let pending = "";
  socket.on("error", () => {});
  socket.on("data", (chunk) => {
    pending += chunk.toString("utf8");
    const lines = pending.split("\\n");
    pending = lines.pop();
    for (const line of lines) {
      const request = JSON.parse(line);
      if (request.method === "shutdown") process.exit(0);
      socket.write(JSON.stringify(answer(request)) + "\\n");
    }
  });
});
server.listen(socketPath);
process.stdin.on("end", () => process.exit(0));
process.stdin.resume();
`;

function textOf(result: DynamicRecord): string {
  assert(isValueArray(result.content));
  return result.content
    .filter(isDynamicRecord)
    .map((item) => String(item.text))
    .join("\n");
}

function shownMessage({ message, expected }: RefusalCase): string {
  if (expected === "profile-access") return message.replace(START_AGAIN, "");
  return expected.startsWith("find-prompt")
    ? message.replace(`${PROMPT_CLOSED}, and changed nothing else`, PROMPT_OPEN)
    : message;
}

function checkText(name: string, text: string, item: RefusalCase): void {
  const { expected } = item;
  assert(text.includes(shownMessage(item)), `${name}: the reason of the driver is missing.`);
  assert.equal(text.includes(TURN_ON), expected.startsWith("turn-on"), `${name}: wrong next step.`);
  assert.equal(text.includes(FIND_PROMPT), expected.startsWith("find-prompt"), `${name}: wrong open prompt step.`);
  assert.equal(text.includes(PROFILE_SWITCH), expected === "profile-access", `${name}: wrong setting step.`);
  assert(!text.includes(START_AGAIN), `${name}: tells the person to start the driver again.`);
  assert.equal(text.includes(DRIVER_HINT), expected === "driver", `${name}: wrong driver hint.`);
  assert.equal(text.includes(TAB_LEFT), expected.endsWith("-and-tab"), `${name}: wrong open tab note.`);
  if (expected.startsWith("find-prompt"))
    assert(!text.includes(PROMPT_CLOSED), `${name}: says that the prompt is closed.`);
}

function checkStructured(name: string, structured: unknown, item: RefusalCase): void {
  assert(isDynamicRecord(structured) && isDynamicRecord(structured.refusal), `${name}: no refusal.`);
  const { expected } = item;
  assert.equal(structured.refusal.message, shownMessage(item), `${name}: wrong structured reason.`);
  assert.deepEqual(structured.refusal.detail, item.detail, `${name}: the driver detail changed.`);
  assert.equal(String(structured.hint).includes(TURN_ON), expected.startsWith("turn-on"), `${name}: wrong hint.`);
  assert.equal(
    String(structured.hint).includes(FIND_PROMPT),
    expected.startsWith("find-prompt"),
    `${name}: wrong hint.`,
  );
  assert.equal(Object.hasOwn(structured, "next_call"), expected === "driver", `${name}: wrong next call.`);
}

async function sharedComputerAnswer(tool: string, text: string): Promise<string> {
  const computer = {
    id: "bob-pc",
    name: "Bob-PC",
    platform: "win32",
    home: "C:\\Users\\bob",
    shell: "powershell",
    access: "full",
    computerUse: true,
  } as const;
  const result = await Effect.runPromise(
    runUserComputerTool(
      { computers: () => [computer], call: () => Effect.succeed({ text, image: null }) },
      ["member-bob"],
      { id: AGENT_ID, name: "Ada" },
      { action: "computer_use", tool, arguments: { pid: 42, window_id: 7 } },
    ),
  );
  assert.equal(result.success, true);
  return textOf({ content: result.contentItems });
}

async function checkSharedComputer(currentAnswer: string): Promise<string> {
  const oldAnswer = `refused (browser_consent_required): ${NO_GRANT}${START_AGAIN}\nNext: ${DRIVER_HINT}`;
  const old = await sharedComputerAnswer("browser_prepare", oldAnswer);
  assert(old.startsWith(oldAnswer), "The answer of the old computer changed.");
  assert(old.includes(PROFILE_SWITCH) && old.includes(OLD_VERSION), "An old computer gets no update step.");
  assert(old.includes('"Bob-PC"'), "The step does not name the computer.");
  assert.equal(await sharedComputerAnswer("browser_prepare", currentAnswer), currentAnswer);
  assert.equal(await sharedComputerAnswer("browser_prepare", "attached"), "attached");
  assert.equal(await sharedComputerAnswer("get_window_state", oldAnswer), oldAnswer);
  return old;
}

function checkSettingSearch(): Record<string, string[]> {
  const found = Object.fromEntries(
    [...SETTING_SEARCHES, "browser profile", "computer use not ready"].map((query) => [
      query,
      searchSettingLinks(query).map(({ id }) => id),
    ]),
  );
  for (const query of SETTING_SEARCHES)
    assert.equal(found[query]?.[0], "computer-use.browser-profiles", `${query}: finds ${found[query]?.join(", ")}`);
  assert(found["browser profile"]?.includes("agent.browser-profile"), "The agent browser profile is not found.");
  assert.equal(found["computer use not ready"]?.[0], "computer-use.permissions");
  return found;
}

async function main(): Promise<void> {
  const directory = await mkdtemp(join(tmpdir(), "ob-cbs-"));
  const executable = join(directory, "cua-driver");
  await writeFile(executable, `#!${process.execPath}\n${FAKE_DRIVER}`, { mode: 0o755 });
  const runtime = new CuaDriverRuntime({
    executable,
    endpoint: { kind: "unix-socket", directory: join(directory, "s") },
    stateDirectory: join(directory, "d"),
    supported: true,
    hostBundleId: "run.openbot.computer-use-browser-setup-e2e",
    platform: "linux",
    readPermissions: async () => [],
  });
  const addressFor = (tapId: string) => runtime.mcpServerConfig(tapId)?.args.at(-1) ?? null;
  const client = new CuaDriverDaemonClient(() => addressFor(AGENT_ID), AGENT_ID);
  const shared = new RemoteComputerUse({
    listAddress: () => runtime.tapAddress(),
    addressFor,
    turnStarted: (tapId, threadId) => runtime.agentTurnStarted(tapId, threadId),
    turnEnded: (tapId, threadId) => runtime.agentTurnEnded(tapId, threadId),
    stopAgent: (tapId) => runtime.stopAgentComputerUse(tapId),
    encodeImage: () => null,
  });
  try {
    assert.equal((await Effect.runPromise(runtime.state())).status, "ready");
    const report: Record<string, { expected: Expected; answer: string }> = {};
    let profileAccessAnswer = "";
    for (const [name, item] of Object.entries(CASES)) {
      const answer = await Effect.runPromise(client.call("browser_prepare", { fake: name }));
      assert(answer.ok && isDynamicRecord(answer.result));
      const local = textOf(answer.result);
      checkText(name, local, item);
      checkStructured(name, answer.result.structuredContent, item);
      const remote = await Effect.runPromise(
        shared.call(
          { serverId: "server-vps", serverName: "Team VPS", agentId: AGENT_ID, agentName: "Ada", agentColor: null },
          "browser_prepare",
          { fake: name },
          Date.now(),
        ),
      );
      checkText(`${name} on a shared computer`, remote.text, item);
      if (item.expected === "profile-access") profileAccessAnswer = remote.text;
      report[name] = { expected: item.expected, answer: local.split("\nstructuredContent as JSON")[0] ?? "" };
    }
    assert(profileAccessAnswer, "No case for the profile access.");
    const oldComputer = await checkSharedComputer(profileAccessAnswer);
    const settingSearch = checkSettingSearch();
    await mkdir(OUT, { recursive: true });
    await writeFile(
      join(OUT, "report.json"),
      `${JSON.stringify({ ...report, oldComputer, settingSearch }, null, 2)}\n`,
    );
    process.stdout.write(`PASS ${Object.keys(CASES).length} refusals ${join(OUT, "report.json")}\n`);
  } finally {
    await Effect.runPromise(client.close());
    await Effect.runPromise(runtime.stop());
    await rm(directory, { recursive: true, force: true });
  }
}

await main();
process.exit(0);
