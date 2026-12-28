import assert from "node:assert/strict";
import { mkdirSync, writeFileSync } from "node:fs";
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { AGENT_PROVIDERS } from "@openbot/contracts/ipc";
import { Effect } from "effect";
import { readJsonLines } from "./complete-lines";
import { makePass } from "./e2e-report";
import { fakeCodexProgram } from "./provider-fakes/codex-app-server";
import { idleAgentBrowser } from "./provider-fakes/host";
import { isIdle, waitFor } from "./wait-for";

const OUT = resolve(import.meta.dirname, "../.openbot-build/pinned-message-agent-tool-e2e");
const root = await mkdtemp(join(tmpdir(), "openbot-pin-tool-"));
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
const { runCauseEffect } = await import("../src/backend/effect-boundary");
const { MailboxStore } = await import("../src/backend/mailbox-store");
const { OpenBotDatabase } = await import("../src/backend/openbot-database");

const CALL_MARK = "PIN-CALL";
const PERSON = { id: "local", name: "Alex" };
const DECISION = "We decided: ship on Friday.";
const QUOTE = "ship on Friday";
const NEWER_COPIES = 25;
const NEWER_INSTRUCTIONS = 20;
const BRIEF_MARK = "WRITE-THE-BRIEF";
const BRIEF = "Morning brief for Monday: two meetings.";
const BRIEF_QUOTE = "brief for Monday";

const TURN_STEPS = `
const turnSteps = new Map();
const answers = new Map();
const DATABASE = ${JSON.stringify(join(userData, "openbot.db"))};
const nextStep = (threadId, turnId) => {
  const steps = turnSteps.get(turnId) || [];
  const step = steps.shift();
  if (!step) return finish(threadId, turnId, answers.get(turnId));
  const { __tool, ...args } = step;
  const id = "step-" + turnId + "-" + steps.length;
  waiting.set(id, { threadId, turnId });
  write({
    id,
    method: "item/tool/call",
    params: { threadId, turnId, callId: "call-" + id, namespace: "openbot", tool: "tool_call", arguments: { name: "openbot." + __tool, arguments: args } },
  });
};
`;
const RUN_TURN_STEPS = `
    const written = message.method === "turn/start" ? inputText(message).match(/<<WRITE(.*?)WRITE>>/) : null;
    if (written) {
      const { threadId } = message.params;
      const turnId = startTurn(message);
      const { text, quotes } = JSON.parse(written[1]);
      const withDay = (value) => value.replace("DAY", "day " + turnId.slice("turn-".length));
      const own = withDay(text);
      const item = { type: "agentMessage", id: "written-" + turnId, text: own, phase: "commentary" };
      write({ method: "item/completed", params: { threadId, turnId, item } });
      const saved = () => {
        const { DatabaseSync } = require("node:sqlite");
        const database = new DatabaseSync(DATABASE, { readOnly: true });
        const row = database.prepare("SELECT 1 FROM projection_thread_messages WHERE json_extract(message_json, '$.text') = ? AND json_extract(message_json, '$.status') = 'completed'").get(own);
        database.close();
        return row;
      };
      const pinWhenSaved = () => {
        if (!saved()) return setTimeout(pinWhenSaved, 25);
        answers.set(turnId, own);
        turnSteps.set(turnId, quotes.map((quote) => ({ __tool: "pin_message", quote: withDay(quote) })));
        nextStep(threadId, turnId);
      };
      pinWhenSaved();
      continue;
    }
    if (message.method === "turn/start" && inputText(message).includes(${JSON.stringify(BRIEF_MARK)})) {
      finish(message.params.threadId, startTurn(message), ${JSON.stringify(BRIEF)});
      continue;
    }
    const marked = message.method === "turn/start" ? markedCall(inputText(message)) : null;
    if (Array.isArray(marked)) {
      const turnId = startTurn(message);
      turnSteps.set(turnId, marked);
      nextStep(message.params.threadId, turnId);
      continue;
    }
    if (!message.method && waiting.has(message.id) && turnSteps.has(waiting.get(message.id).turnId)) {
      const { threadId, turnId } = waiting.get(message.id);
      waiting.delete(message.id);
      log({ turnId, result: message.result ?? null, error: message.error ?? null });
      nextStep(threadId, turnId);
      continue;
    }
`;
const FAKE_CODEX = fakeCodexProgram({
  logPath: fakeLog,
  callMark: CALL_MARK,
  setup: TURN_STEPS,
  onMessage: RUN_TURN_STEPS,
});

interface ToolLog {
  turnId: string;
  result: { success: boolean; contentItems: { type: string; text: string }[] } | null;
  error: unknown;
}

const report: {
  calls: { name: string; success: boolean; text: string }[];
  checks: { name: string; passed: boolean }[];
  passed: boolean;
  error?: string;
} = { calls: [], checks: [], passed: false };

const pass = makePass(report.checks);

await writeFile(fakeCodex, FAKE_CODEX, { mode: 0o755 });
const database = new OpenBotDatabase(userData);
const store = new AgentStore(userData, home, database);
const mailbox = new MailboxStore(userData, store.sharedRoot, store.database);
const agents = new AgentService({
  store,
  mailbox,
  browser: idleAgentBrowser,
  preferredProvider: "codex",
  offProviders: AGENT_PROVIDERS.filter((provider) => provider !== "codex"),
  timezone: () => "UTC",
});

const idle = (agentId: string) =>
  waitFor(
    "the turns to end",
    () =>
      isIdle(agents, agentId) &&
      agents.listTasks(agentId).tasks.every((task) => task.state !== "running" && task.state !== "queued"),
  );

interface PinArgs {
  quote?: string;
  pinned?: boolean;
}

const pinCall = (args: PinArgs) => ({ __tool: "pin_message", ...args });
const callText = (args: PinArgs) => `${CALL_MARK} <<ARGS${JSON.stringify(pinCall(args))}ARGS>>`;
const stepsText = (steps: PinArgs[]) => `${CALL_MARK} <<ARGS${JSON.stringify(steps.map(pinCall))}ARGS>>`;

async function say(agentId: string, text: string) {
  await runCauseEffect(agents.sendMessage({ agentId, text }, PERSON));
  await idle(agentId);
}

async function call(name: string, agentId: string, text: string, where: "chat" | "new-thread" = "chat") {
  const before = readJsonLines<ToolLog>(fakeLog).length;
  if (where === "chat") await runCauseEffect(agents.sendMessage({ agentId, text }, PERSON));
  else await runCauseEffect(agents.startTask({ agentId, text }, PERSON));
  const entry = await waitFor(`${name} tool result`, () => readJsonLines<ToolLog>(fakeLog)[before]);
  await idle(agentId);
  const result = {
    success: entry.result?.success === true,
    text: entry.result?.contentItems.map((item) => item.text).join("\n") ?? JSON.stringify(entry.error),
  };
  report.calls.push({ name, ...result });
  return result;
}

async function pinThenUnpin(name: string, agentId: string, text: string, quote: string) {
  const before = readJsonLines<ToolLog>(fakeLog).length;
  await runCauseEffect(
    agents.sendMessage({ agentId, text: `${text} ${stepsText([{}, { quote, pinned: false }])}` }, PERSON),
  );
  const results = await waitFor(`${name} tool results`, () => {
    const entries = readJsonLines<ToolLog>(fakeLog).slice(before);
    return entries.length === 2 ? entries : undefined;
  });
  await idle(agentId);
  const [pinned, unpinned] = results.map((entry) => ({
    success: entry.result?.success === true,
    text: entry.result?.contentItems.map((item) => item.text).join("\n") ?? JSON.stringify(entry.error),
  }));
  assert.ok(pinned && unpinned);
  report.calls.push({ name: `${name}: pin`, ...pinned }, { name: `${name}: unpin`, ...unpinned });
  return { pinned, unpinned };
}

const addRoutine = (agentId: string, name: string, instruction: string, runIn: "chat" | "thread" = "chat") =>
  agents.createRoutine({
    agentId,
    name,
    instruction,
    active: false,
    timezone: "UTC",
    schedule: { kind: "daily", time: "09:00" },
    runIn,
  });

async function runRoutine(agentId: string, routineId: string) {
  const queued = await runCauseEffect(agents.testRoutine({ agentId, routineId }));
  const run = await waitFor("the routine run to end", () =>
    agents
      .listRoutineRuns({ agentId, routineId })
      .find(({ id, status }) => id === queued.id && (status === "succeeded" || status === "failed")),
  );
  await idle(agentId);
  return run;
}

async function pinFromRoutine(name: string, agentId: string, routineId: string) {
  const before = readJsonLines<ToolLog>(fakeLog).length;
  await runRoutine(agentId, routineId);
  const entry = readJsonLines<ToolLog>(fakeLog)[before];
  assert.ok(entry, `${name}: no tool result`);
  const result = {
    success: entry.result?.success === true,
    text: entry.result?.contentItems.map((item) => item.text).join("\n") ?? JSON.stringify(entry.error),
  };
  report.calls.push({ name, ...result });
  return result;
}

const pins = (agentId: string) => agents.listPinnedMessages(agentId).pins;

try {
  await runCauseEffect(agents.initialize());
  const agent = await runCauseEffect(
    agents.createAgent({
      name: "Planner",
      description: "Planner keeps the plan.",
      avatarSeed: "planner",
      avatarHue: null,
      initialMessage: "Hello.",
    }),
  );
  await idle(agent.id);
  await say(agent.id, DECISION);

  const pinned = await call("pin by quote", agent.id, `Pin the message "${QUOTE}". ${callText({ quote: QUOTE })}`);
  const decision = pins(agent.id).find((pin) => pin.text === DECISION);
  pass(
    "A quote pins the message that it names in the agent's own chat",
    pinned.success && decision?.pinnedBy.kind === "agent" && decision.taskId === null && pins(agent.id).length === 1,
    `${pinned.text} ${JSON.stringify(pins(agent.id))}`,
  );
  assert.ok(decision);

  for (let reminder = 1; reminder <= NEWER_COPIES; reminder += 1)
    await say(agent.id, `Reminder ${reminder}: ${QUOTE} stays the plan.`);
  const unpinned = await call(
    "unpin by quote",
    agent.id,
    `Unpin "${QUOTE}". ${callText({ quote: QUOTE, pinned: false })}`,
  );
  pass(
    `An unpin by quote removes the pin under ${NEWER_COPIES} newer unpinned copies`,
    unpinned.success && pins(agent.id).length === 0,
    `${unpinned.text} ${JSON.stringify(pins(agent.id))}`,
  );

  const missing = await call("quote only in the request", agent.id, `Pin "zebra". ${callText({ quote: "zebra" })}`);
  pass(
    "A quote that only the request contains pins nothing",
    !missing.success && pins(agent.id).length === 0,
    missing.text,
  );

  const current = await call("pin the request", agent.id, `Pin this message. ${callText({})}`);
  pass(
    "With no quote, the agent pins the current user message",
    current.success && pins(agent.id).some((pin) => pin.text.startsWith("Pin this message.") && pin.author === "user"),
    `${current.text} ${JSON.stringify(pins(agent.id))}`,
  );

  const sameTurn = await pinThenUnpin("one turn", agent.id, "Draft budget: 40.", "Draft budget");
  pass(
    "The agent unpins by quote a message that it pinned in the same turn",
    sameTurn.pinned.success &&
      sameTurn.unpinned.success &&
      !pins(agent.id).some((pin) => pin.text.startsWith("Draft budget")),
    `${sameTurn.unpinned.text} ${JSON.stringify(pins(agent.id))}`,
  );

  await call("pin the first plan", agent.id, `Release plan: May. ${callText({})}`);
  const replaced = await pinThenUnpin("replace a pin", agent.id, "Release plan: June.", "Release plan");
  const plans = pins(agent.id).filter((pin) => pin.text.startsWith("Release plan"));
  pass(
    "An unpin by quote removes the earlier pin and keeps the pin of the same turn",
    replaced.unpinned.success && plans.length === 1 && plans[0]?.text.startsWith("Release plan: June.") === true,
    `${replaced.unpinned.text} ${JSON.stringify(plans)}`,
  );

  await Effect.runPromise(
    agents.setMessagePinned(
      { agentId: agent.id, messageId: decision.messageId, pinned: true },
      { kind: "person", sender: null },
    ),
  );
  const personPin = await call(
    "unpin a person's pin",
    agent.id,
    `Unpin "We decided". ${callText({ quote: "We decided", pinned: false })}`,
  );
  pass(
    "The agent cannot unpin a person's pin",
    !personPin.success &&
      personPin.text.includes("A person pinned") &&
      pins(agent.id).some((pin) => pin.messageId === decision.messageId && pin.pinnedBy.kind === "person"),
    personPin.text,
  );

  const inThread = await call("pin in a side thread", agent.id, `Thread note. ${callText({})}`, "new-thread");
  const task = agents.listTasks(agent.id).tasks.find((candidate) => candidate.origin !== "agent");
  pass(
    "The agent pins in a side thread, and the pin names that thread",
    inThread.success &&
      task !== undefined &&
      pins(agent.id).some((pin) => pin.taskId === task.id && pin.text.startsWith("Thread note.")),
    `${inThread.text} ${JSON.stringify(pins(agent.id))}`,
  );

  const briefPins = () => pins(agent.id).filter((pin) => pin.text.includes(BRIEF_QUOTE));
  await runRoutine(agent.id, addRoutine(agent.id, "Morning brief", `${BRIEF_MARK} now.`).id);
  const ownThread = addRoutine(agent.id, "Pin in its thread", callText({ quote: BRIEF_QUOTE }), "thread");
  const notShared = await pinFromRoutine("routine with reports in its thread", agent.id, ownThread.id);
  pass(
    "A routine that keeps its reports in its thread does not pin in the main chat",
    !notShared.success && briefPins().length === 0,
    `${notShared.text} ${JSON.stringify(briefPins())}`,
  );

  const pinBrief = addRoutine(agent.id, "Pin the brief", callText({ quote: BRIEF_QUOTE }));
  const byRoutine = await pinFromRoutine("pin from another routine", agent.id, pinBrief.id);
  pass(
    "A routine pins the report of another routine in the main chat, not its own instruction",
    byRoutine.success && briefPins().length === 1 && briefPins()[0]?.text === BRIEF && briefPins()[0]?.taskId === null,
    `${byRoutine.text} ${JSON.stringify(briefPins())}`,
  );

  const unpinBrief = addRoutine(agent.id, "Unpin the brief", callText({ quote: BRIEF_QUOTE, pinned: false }));
  const unpinnedByRoutine = await pinFromRoutine("unpin from another routine", agent.id, unpinBrief.id);
  pass(
    "A routine unpins that report again",
    unpinnedByRoutine.success && briefPins().length === 0,
    `${unpinnedByRoutine.text} ${JSON.stringify(briefPins())}`,
  );

  const pinNothing = addRoutine(agent.id, "Pin nothing", callText({ quote: "purple walrus" }));
  for (const run of ["first", "second"]) {
    const nothing = await pinFromRoutine(`quote only in the instruction, ${run} run`, agent.id, pinNothing.id);
    pass(
      `A quote that only the routine's instruction contains pins nothing in the ${run} run`,
      !nothing.success && !pins(agent.id).some((pin) => pin.text.includes("purple walrus")),
      nothing.text,
    );
  }

  const frequent = addRoutine(agent.id, "Frequent check", `${BRIEF_MARK} here.`, "thread");
  await runRoutine(agent.id, frequent.id);
  const setInstruction = (instruction: string) =>
    agents.updateRoutine({ agentId: agent.id, routineId: frequent.id, instruction });
  setInstruction(`Keep the ${BRIEF_QUOTE} in mind.`);
  for (let run = 1; run <= NEWER_INSTRUCTIONS; run += 1) await runRoutine(agent.id, frequent.id);
  setInstruction(callText({ quote: BRIEF_QUOTE }));
  const underInstructions = await pinFromRoutine("report under newer instructions", agent.id, frequent.id);
  pass(
    `A routine pins its earlier report under ${NEWER_INSTRUCTIONS} newer instructions with the same words`,
    underInstructions.success && briefPins().length === 1 && briefPins()[0]?.text === BRIEF,
    `${underInstructions.text} ${JSON.stringify(briefPins())}`,
  );

  const writes = (text: string, ...quotes: string[]) => `<<WRITE${JSON.stringify({ text, quotes })}WRITE>>`;
  const newestPin = () => pins(agent.id)[0]?.text ?? "";
  const lastReport = async () =>
    (await runCauseEffect(agents.readConversation(agent.id))).messages
      .filter((message) => message.author === "assistant")
      .at(-1)?.text ?? "";
  const planner = addRoutine(agent.id, "Garden plan", "Wait.");
  const runPlanner = async (name: string, instruction: string) => {
    agents.updateRoutine({ agentId: agent.id, routineId: planner.id, instruction });
    const before = readJsonLines<ToolLog>(fakeLog).length;
    await runRoutine(agent.id, planner.id);
    const calls = readJsonLines<ToolLog>(fakeLog)
      .slice(before)
      .map((entry) => ({
        success: entry.result?.success === true,
        text: entry.result?.contentItems.map((item) => item.text).join("\n") ?? JSON.stringify(entry.error),
      }));
    report.calls.push(...calls.map((result, index) => ({ name: `${name}, call ${index + 1}`, ...result })));
    return calls;
  };
  const plan = "**Garden plan**, DAY: water the roses.";
  await say(agent.id, "Each morning, write a Garden plan for me and pin it.");
  for (const [name, text] of [
    ["first run", plan],
    ["next run", plan],
    ["run with an intro line", `Good morning! Here is the plan for today:\n\n${plan}`],
  ] as const) {
    const [planned] = await runPlanner(`own text, ${name}`, writes(text, "Garden plan"));
    pass(
      `A routine pins the text of its current run, not the request or an earlier report (${name})`,
      planned?.success === true && newestPin() === (await lastReport()),
      `${planned?.text} ${newestPin()}`,
    );
  }

  const chatPlan = (await runCauseEffect(agents.readConversation(agent.id))).messages.findLast((message) =>
    message.text.startsWith("**Garden plan**"),
  );
  assert.ok(chatPlan);
  await Effect.runPromise(
    agents.setMessagePinned(
      { agentId: agent.id, messageId: chatPlan.id, pinned: true },
      { kind: "person", sender: null },
    ),
  );
  const threadPlans = () => pins(agent.id).filter((pin) => pin.taskId !== null && pin.text.includes("Garden plan"));
  const plansBefore = threadPlans().length;
  const [ownUnpinned] = await runPlanner(
    "unpin under a person's pin",
    callText({ quote: "Garden plan", pinned: false }),
  );
  pass(
    "A routine unpins its own pin when a person pinned a matching message in the chat",
    ownUnpinned?.success === true &&
      threadPlans().length === plansBefore - 1 &&
      pins(agent.id).some((pin) => pin.messageId === chatPlan.id),
    `${ownUnpinned?.text} ${JSON.stringify(threadPlans())}`,
  );

  await say(agent.id, "Thanks, the Garden plan helps me a lot.");
  const pinsBefore = JSON.stringify(pins(agent.id));
  const [unclear] = await runPlanner("unclear quote", writes(`Good morning! ${plan}`, "Garden plan"));
  pass(
    "A quote that fits both a chat message and a sentence of the current run pins nothing and shows both",
    unclear?.success === false &&
      unclear.text.includes("helps me a lot") &&
      unclear.text.includes("Good morning!") &&
      JSON.stringify(pins(agent.id)) === pinsBefore,
    unclear?.text ?? "",
  );
  const longer = await runPlanner(
    "longer quote",
    writes(`Good morning! ${plan}`, "Garden plan", "**Garden plan**, DAY"),
  );
  pass(
    "A longer quote then pins the text of the current run",
    longer[1]?.success === true && newestPin() === (await lastReport()),
    `${JSON.stringify(longer)} ${newestPin()}`,
  );

  for (const [name, sentence] of [
    ["in a sentence", 'I will pin the message with "We decided: ship on Friday", DAY.'],
    ["in a blockquote", "I will pin this message, DAY:\n\n> **We decided: ship on Friday**"],
    ["in quotation marks", "I will pin this message, DAY:\n“We decided: ship on Friday”"],
  ] as const) {
    await Effect.runPromise(
      agents.setMessagePinned(
        { agentId: agent.id, messageId: decision.messageId, pinned: false },
        { kind: "person", sender: null },
      ),
    );
    const announced = await runPlanner(
      `pin that the agent announces ${name}`,
      writes(sentence, "We decided: ship", "ship on Friday."),
    );
    pass(
      `An agent that repeats the message ${name} pins the chat message with a longer quote, never its own text`,
      announced[0]?.success === false && announced[1]?.success === true && newestPin() === DECISION,
      `${JSON.stringify(announced)} ${newestPin()}`,
    );
  }

  const known = new Set(agents.listRoutines(agent.id).map(({ id }) => id));
  const sidePlan = "Side plan: paint the fence.";
  await runCauseEffect(
    agents.startTask(
      {
        agentId: agent.id,
        text: `${sidePlan} ${CALL_MARK} <<ARGS${JSON.stringify({
          __tool: "create_routine",
          name: "Side routine",
          instruction: "Wait for the plan.",
          timezone: "UTC",
          schedule: { kind: "daily", time: "09:00" },
        })}ARGS>>`,
      },
      PERSON,
    ),
  );
  const sideRoutine = await waitFor("the routine of the side thread", () =>
    agents.listRoutines(agent.id).find(({ id }) => !known.has(id)),
  );
  await idle(agent.id);
  agents.updateRoutine({
    agentId: agent.id,
    routineId: sideRoutine.id,
    instruction: callText({ quote: "paint the fence" }),
  });
  const inSource = await pinFromRoutine("routine made in a side thread", agent.id, sideRoutine.id);
  const sideTask = agents.listTasks(agent.id).tasks.find((candidate) => candidate.title.startsWith("Side plan"));
  const sidePin = pins(agent.id).find((pin) => pin.text.startsWith(sidePlan));
  pass(
    "A routine made in a side thread pins in that thread",
    inSource.success && sideTask !== undefined && sidePin?.taskId === sideTask.id,
    `${inSource.text} ${JSON.stringify(sidePin)} ${JSON.stringify(sideTask)}`,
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
