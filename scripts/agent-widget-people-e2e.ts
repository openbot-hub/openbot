import assert from "node:assert/strict";
import { mkdirSync, writeFileSync } from "node:fs";
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { AGENT_PROVIDERS } from "@openbot/contracts/ipc";
import type { DynamicRecord } from "@openbot/contracts/runtime-values";
import { Effect } from "effect";
import type { z } from "zod";
import type { customWidgetToolSchema } from "../src/backend/agent/custom-widget-tools";
import { readJsonLines } from "./complete-lines";
import { makePass } from "./e2e-report";
import { fakeCodexProgram } from "./provider-fakes/codex-app-server";
import { idleAgentBrowser } from "./provider-fakes/host";
import { recordToolCall, type ToolLog } from "./provider-fakes/tool-calls";
import { waitFor, waitForIdle } from "./wait-for";

const OUT = resolve(import.meta.dirname, "../.openbot-build/agent-widget-people-e2e");
const root = await mkdtemp(join(tmpdir(), "openbot-widget-people-"));
const userData = join(root, "user-data");
const home = join(root, "home");
const fakeCodex = join(root, "codex");
const fakeLog = join(root, "codex.jsonl");

process.env.HOME = home;
process.env.CODEX_HOME = join(home, ".codex");
process.env.OPENBOT_CODEX_PATH = fakeCodex;
mkdirSync(home, { recursive: true });

const { AgentService } = await import("../src/backend/agent-service");
const { AgentStore } = await import("../src/backend/agent-store");
const { AgentThreadStore } = await import("../src/backend/agent-threads/agent-thread-store");
const { CustomWidgetStore } = await import("../src/backend/custom-widget-store");
const { runCauseEffect } = await import("../src/backend/effect-boundary");
const { MailboxStore } = await import("../src/backend/mailbox-store");
const { OpenBotDatabase } = await import("../src/backend/openbot-database");

const ALEX = { id: "member-alex", name: "Alex" };
const SAM = { id: "member-sam", name: "Sam" };
const UNKNOWN = "does not know which person";
const NOT_FOUND = "No widget of yours for this person";

const FAKE_CODEX = fakeCodexProgram({
  logPath: fakeLog,
  cases: `
    case "turn/start": {
      const text = inputText(message);
      const mark = text.includes("Task report from OpenBot") ? null : [...text.matchAll(/CALL:([A-Za-z0-9_-]+):END/g)].at(-1);
      const turnId = startTurn(message);
      if (!mark) return setTimeout(() => finish(params.threadId, turnId), 20);
      const { tool, args, later } = JSON.parse(Buffer.from(mark[1], "base64url").toString());
      if (!later) return callTool(params.threadId, turnId, tool, args);
      finish(params.threadId, turnId, "The work started.");
      return setTimeout(() => {
        const ownTurnId = "own-" + turnId;
        const link = later === "linked" ? { continues: [turnId] } : {};
        write({ method: "turn/started", params: { threadId: params.threadId, unprompted: true, ...link, turn: { id: ownTurnId } } });
        callTool(params.threadId, ownTurnId, tool, args);
      }, 200);
    }`,
});

const report: {
  calls: { name: string; turnId: string; success: boolean | null; text: string }[];
  checks: { name: string; passed: boolean }[];
  passed: boolean;
  error?: string;
} = { calls: [], checks: [], passed: false };
const pass = makePass(report.checks);

await writeFile(fakeCodex, FAKE_CODEX, { mode: 0o755 });
const database = new OpenBotDatabase(userData);
const store = new AgentStore(userData, home, database);
const mailbox = new MailboxStore(userData, store.sharedRoot, store.database);
const widgets = new CustomWidgetStore(join(userData, "custom-widgets.json"));
const agents = new AgentService({
  store,
  mailbox,
  browser: idleAgentBrowser,
  customWidgets: widgets,
  preferredProvider: "codex",
  offProviders: AGENT_PROVIDERS.filter((provider) => provider !== "codex"),
  timezone: () => "UTC",
  approvalAutomation: {
    autoApproves: () => true,
    set: () => Effect.succeed({ defaultAutoApprove: true, autoApproveOverrides: {} }),
  },
});

type WidgetCall = z.input<typeof customWidgetToolSchema>;
type Later = "linked" | "unlinked";

const mark = (tool: string, args: DynamicRecord, later?: Later) =>
  `CALL:${Buffer.from(JSON.stringify({ tool, args, later })).toString("base64url")}:END`;
const widgetCall = (args: WidgetCall, later?: Later) => mark("home_screen_widget", args, later);
const toolLogs = () => readJsonLines<ToolLog>(fakeLog);
let chiefId = "";

async function lastCall(name: string, calls: number, start: () => Promise<unknown>) {
  const before = toolLogs().length;
  await start();
  const entry = await waitFor(`${name} tool result`, () => toolLogs()[before + calls - 1]);
  await waitForIdle(agents, chiefId);
  return recordToolCall(report.calls, name, entry);
}

const say = (text: string, sender: typeof ALEX) =>
  runCauseEffect(agents.sendMessage({ agentId: chiefId, text }, sender));
const inChat = (name: string, sender: typeof ALEX, args: WidgetCall, later?: Later) =>
  lastCall(name, 1, () => say(widgetCall(args, later), sender));
const inTask = (name: string, sender: typeof ALEX, args: WidgetCall) =>
  lastCall(name, 2, () => say(mark("start_task", { title: name, brief: widgetCall(args) }), sender));
const inRoutine = (name: string, instruction: string, calls = 1) =>
  lastCall(name, calls, () => {
    const routine = agents.createRoutine({
      agentId: chiefId,
      name,
      instruction,
      active: false,
      timezone: "UTC",
      schedule: { kind: "daily", time: "09:00" },
    });
    return runCauseEffect(agents.testRoutine({ agentId: chiefId, routineId: routine.id }));
  });
const note = (name: string): WidgetCall => ({ action: "create", name, layout: "text", text: "One" });
const list: WidgetCall = { action: "list" };

try {
  await runCauseEffect(widgets.initialize());
  await runCauseEffect(agents.initialize());
  const chief = await runCauseEffect(
    agents.createAgent({
      name: "Chief",
      description: "Chief helps with widgets.",
      avatarSeed: "chief",
      avatarHue: null,
      initialMessage: "Hello.",
    }),
  );
  chiefId = chief.id;
  await waitForIdle(agents, chiefId);
  await inChat("Alex creates a widget", ALEX, note("Alex steps"));
  await inChat("Sam creates a widget", SAM, note("Sam steps"));
  const alexWidget = widgets.all().find(({ name }) => name === "Alex steps")?.id ?? "";
  const nameOf = (id: string) => widgets.find(id)?.name;
  const onlyAlex = (text: string) => text.includes("Alex steps") && !text.includes("Sam steps");

  const taskList = await inTask("task of Alex lists", ALEX, list);
  pass(
    "A side thread that the agent started lists the widgets of the person who asked, and no others",
    taskList.success && onlyAlex(taskList.text),
    taskList.text,
  );
  const foreign = await inTask("task of Sam updates Alex", SAM, {
    action: "update",
    widgetId: alexWidget,
    name: "Taken",
  });
  pass(
    "A side thread cannot change the widget of another person",
    !foreign.success && foreign.text.includes(NOT_FOUND) && nameOf(alexWidget) === "Alex steps",
    foreign.text,
  );
  const taskUpdate = await inTask("task of Alex updates", ALEX, {
    action: "update",
    widgetId: alexWidget,
    name: "Alex steps 2",
  });
  pass(
    "A side thread updates the widget of the person who asked",
    taskUpdate.success && nameOf(alexWidget) === "Alex steps 2",
    taskUpdate.text,
  );
  const taskCreate = await inTask("task of Alex creates", ALEX, note("From a task"));
  pass(
    "A side thread still cannot create a widget",
    !taskCreate.success && taskCreate.text.includes("not from a task thread"),
    taskCreate.text,
  );

  for (const later of ["linked", "unlinked"] as const) {
    const after = await inRoutine(`routine continues, ${later}`, widgetCall(list, later));
    pass(
      `A routine that continues by itself (${later}) lists the widgets as in its run`,
      after.success && after.text.includes("Alex steps 2") && after.text.includes("Sam steps"),
      after.text,
    );
    const change = await inRoutine(
      `routine continues and updates, ${later}`,
      widgetCall({ action: "update", widgetId: alexWidget, name: "Taken" }, later),
    );
    pass(
      `A routine that continues by itself (${later}) keeps the limits of a routine`,
      !change.success && change.text.includes("A routine can only") && nameOf(alexWidget) === "Alex steps 2",
      change.text,
    );
  }
  const routineTask = await inRoutine(
    "a task of a routine",
    mark("start_task", {
      title: "Routine task",
      brief: widgetCall({ action: "update", widgetId: alexWidget, name: "Taken" }),
    }),
    2,
  );
  pass(
    "A side thread that a routine started keeps the limits of a routine",
    !routineTask.success && routineTask.text.includes("A routine can only"),
    routineTask.text,
  );

  const linked = await inChat("the chat of Alex continues, linked", ALEX, list, "linked");
  pass("A chat that continues by itself keeps its person", linked.success && onlyAlex(linked.text), linked.text);
  const nested = await lastCall("the chat of Alex continues and starts a task", 2, () =>
    say(mark("start_task", { title: "Nested task", brief: widgetCall(list) }, "linked"), ALEX),
  );
  pass(
    "A side thread that a continued chat started keeps the person",
    nested.success && onlyAlex(nested.text),
    nested.text,
  );
  const unlinked = await inChat("the chat of Alex continues, unlinked", ALEX, list, "unlinked");
  pass(
    "A turn with no known person says so and does not say that there are no widgets",
    !unlinked.success && unlinked.text.includes(UNKNOWN),
    unlinked.text,
  );
  const routineThreads = new AgentThreadStore(database).list(chiefId).filter(({ routineId }) => routineId !== null);
  for (const [index, [writer, sender]] of (
    [
      ["a signed-in person", SAM],
      ["a signed-out person", undefined],
    ] as const
  ).entries()) {
    const thread = routineThreads[index];
    assert.ok(thread, "Each routine has its own thread.");
    agents.reopenTask({ agentId: chiefId, taskId: thread.taskId });
    const written = await lastCall(`${writer} writes in the thread of a routine, unlinked`, 1, () =>
      runCauseEffect(
        agents.sendMessage({ agentId: chiefId, taskId: thread.taskId, text: widgetCall(list, "unlinked") }, sender),
      ),
    );
    pass(
      `Work that ${writer} started in the thread of a routine does not get the widgets of other people`,
      !written.success && written.text.includes(UNKNOWN),
      written.text,
    );
  }
  const teammate = await runCauseEffect(
    agents.createAgentProfile({ name: "Editor", description: "Editor", avatarSeed: "editor", avatarHue: null }),
  );
  const request = { recipientAgentIds: [chiefId], text: widgetCall(list) };
  const fromTeammate = await lastCall("a teammate asks", 2, () =>
    runCauseEffect(agents.sendMessage({ agentId: teammate.id, text: mark("send_message", request) }, ALEX)),
  );
  pass(
    "A request from a teammate gets no widgets",
    !fromTeammate.success && fromTeammate.text.includes(UNKNOWN),
    fromTeammate.text,
  );

  const mainList = await inChat("Alex lists in the main chat", ALEX, list);
  pass(
    "The main chat works as before after routines and side threads",
    mainList.success && onlyAlex(mainList.text) && mainList.text.includes("Alex steps 2"),
    mainList.text,
  );
  report.passed = true;
} catch (error) {
  report.error = error instanceof Error ? (error.stack ?? error.message) : String(error);
  process.exitCode = 1;
} finally {
  await runCauseEffect(agents.stop()).catch(() => {});
  database.close();
  mkdirSync(OUT, { recursive: true });
  writeFileSync(join(OUT, "report.json"), `${JSON.stringify(report, null, 2)}\n`);
  await rm(root, { recursive: true, force: true });
  process.stdout.write(`${report.passed ? "PASS" : "FAIL"} ${join(OUT, "report.json")}\n`);
  if (report.error) process.stdout.write(`${report.error}\n`);
}
