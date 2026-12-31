import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { mkdirSync, writeFileSync } from "node:fs";
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { AGENT_PROVIDERS } from "@openbot/contracts/ipc";
import type {
  ClientComputerCommandEvent,
  ClientComputerUnattended,
} from "@openbot/contracts/team-protocol/client-computer-v1";
import { ClientComputerHub } from "../src/main/client-computer-hub";
import { readJsonLines } from "./complete-lines";
import { fakeCodexProgram } from "./provider-fakes/codex-app-server";
import { idleAgentBrowser } from "./provider-fakes/host";
import { waitFor, waitForIdle } from "./wait-for";

const OUT = resolve(import.meta.dirname, "../.openbot-build/client-computer-unattended-e2e");
const root = await mkdtemp(join(tmpdir(), "openbot-computer-unattended-"));
const userData = join(root, "user-data");
const home = join(root, "home");
const fakeCodex = join(root, "codex");
const fakeLog = join(root, "codex.jsonl");
const planFile = join(root, "plan.json");

process.env.HOME = home;
process.env.CODEX_HOME = join(home, ".codex");
process.env.OPENBOT_CODEX_PATH = fakeCodex;
mkdirSync(home, { recursive: true });

const { AgentService } = await import("../src/backend/agent-service");
const { AgentStore } = await import("../src/backend/agent-store");
const { runCauseEffect } = await import("../src/backend/effect-boundary");
const { MailboxStore } = await import("../src/backend/mailbox-store");
const { OpenBotDatabase } = await import("../src/backend/openbot-database");

const FAKE_CODEX = fakeCodexProgram({
  models: [{ model: "gpt-5.5", displayName: "GPT-5.5" }],
  logPath: fakeLog,
  setup: `const plan = () => JSON.parse(require("node:fs").readFileSync(${JSON.stringify(planFile)}, "utf8"));`,
  cases: `
    case "turn/start": {
      const text = inputText(message);
      const turnId = startTurn(message, "turn-" + process.pid + "-" + (++turns));
      const step = [...text.matchAll(/STEP:([a-z-]+)/g)].at(-1)?.[1];
      const call = step && plan()[step];
      log({ started: turnId, step: step ?? null, note: text.includes("Olga PC") });
      if (!call) return setTimeout(() => finish(params.threadId, turnId), 20);
      return callTool(params.threadId, turnId, call.tool, call.args);
    }`,
});

interface FakeEntry {
  started?: string;
  step?: string | null;
  note?: boolean;
  turnId?: string;
  result?: { success: boolean; contentItems: { text?: string }[] } | null;
}

interface StepResult {
  success: boolean;
  text: string;
  note: boolean;
}

const OWNER = { id: "member-olga", name: "Olga" };
const OTHER = { id: "member-tom", name: "Tom" };
const OWNER_SESSION = "session-olga-desktop";
const RUN = { action: "run", command: "echo update" };

const report: { checks: { name: string; passed: boolean; detail: unknown }[]; passed: boolean; error?: string } = {
  checks: [],
  passed: false,
};

function check(name: string, passed: boolean, detail: unknown): void {
  report.checks.push({ name, passed, detail });
  process.stdout.write(`${passed ? "ok" : "FAIL"} ${name}\n`);
}

const plan: Record<string, { tool: string; args: unknown }> = {};
function planStep(step: string, tool: string, args: unknown): string {
  plan[step] = { tool, args };
  writeFileSync(planFile, JSON.stringify(plan));
  return `STEP:${step}`;
}
const computerStep = (step: string, args: unknown = RUN) => planStep(step, "user_computer", args);

const entries = () => readJsonLines<FakeEntry>(fakeLog);

async function stepResult(step: string): Promise<StepResult> {
  const started = await waitFor(`the turn of ${step}`, () => entries().find((entry) => entry.step === step));
  const ended = await waitFor(`the tool result of ${step}`, () =>
    entries().find((entry) => entry.turnId === started.started),
  );
  return {
    success: ended.result?.success === true,
    text: ended.result?.contentItems.map((item) => item.text ?? "").join("\n") ?? "",
    note: started.note === true,
  };
}

await writeFile(fakeCodex, FAKE_CODEX, { mode: 0o755 });
writeFileSync(planFile, "{}");
const database = new OpenBotDatabase(userData);
const store = new AgentStore(userData, home, database);
const mailbox = new MailboxStore(userData, store.sharedRoot, store.database);
const computers = new ClientComputerHub();
const commands: ClientComputerCommandEvent[] = [];
computers.subscribe((memberId, sessionId, event) => {
  if (memberId !== OWNER.id || sessionId !== OWNER_SESSION || "cancel" in event) return false;
  commands.push(event);
  queueMicrotask(() =>
    computers.resolve(memberId, sessionId, {
      id: event.id,
      ok: true,
      result: { text: "Exit code: 0\nupdate", image: null },
    }),
  );
  return true;
});
const share = (unattended: ClientComputerUnattended | undefined) =>
  computers.setPresence(OWNER.id, OWNER_SESSION, {
    sharing: true,
    computer: {
      id: "machine-olga",
      name: "Olga PC",
      platform: "linux",
      home: "/home/olga",
      shell: "bash",
      access: "full",
      ...(unattended === undefined ? {} : { unattended }),
    },
  });
const agents = new AgentService({
  store,
  mailbox,
  browser: idleAgentBrowser,
  clientComputer: computers,
  preferredProvider: "codex",
  offProviders: AGENT_PROVIDERS.filter((provider) => provider !== "codex"),
});

async function createAgent(name: string) {
  const agent = await runCauseEffect(
    agents.createAgent({
      name,
      description: "Keeps computers up to date.",
      avatarSeed: name.toLowerCase(),
      avatarHue: null,
      initialMessage: "Hello.",
    }),
  );
  await waitForIdle(agents, agent.id);
  return agent;
}

try {
  await runCauseEffect(agents.initialize());
  const ada = await createAgent("Ada");
  const max = await createAgent("Max");

  const chat = async (step: string, agentId: string, person: { id: string; name: string }) => {
    await runCauseEffect(agents.sendMessage({ agentId, text: `Update it. ${computerStep(step)}` }, person));
    const result = await stepResult(step);
    await waitForIdle(agents, agentId);
    return result;
  };
  const routine = async (step: string, agentId: string, instruction = computerStep(step)) => {
    const created = agents.createRoutine({
      agentId,
      name: step,
      instruction,
      active: true,
      timezone: "UTC",
      schedule: { kind: "daily", time: "09:00" },
    });
    await runCauseEffect(agents.testRoutine({ agentId, routineId: created.id }));
    const result = await stepResult(step);
    await waitForIdle(agents, agentId);
    return result;
  };
  const request = async (step: string, start: (instruction: string) => Promise<unknown>) => {
    const text = `Update it. ${computerStep(step)}`;
    const asking = `${step}-ask`;
    await start(planStep(asking, "send_message", { recipientAgentIds: [ada.id], text, expectsReply: false }));
    await stepResult(asking);
    const result = await stepResult(step);
    await waitForIdle(agents, ada.id);
    await waitForIdle(agents, max.id);
    return result;
  };
  const channelId = randomUUID();
  await runCauseEffect(
    agents.channels.command(
      {
        type: "save",
        operationId: randomUUID(),
        channelId,
        draft: {
          name: "Updates",
          title: "",
          instructions: "",
          members: [{ agentId: ada.id }, { agentId: max.id }],
          leadAgentId: ada.id,
        },
      },
      OWNER,
    ),
  );
  const channelIdle = () =>
    waitFor("the channel to be idle", () =>
      agents.channels.store
        .assignments(channelId)
        .every((item) => !["queued", "starting", "running"].includes(item.state)),
    );
  const channel = async (step: string, agentId: string) => {
    await runCauseEffect(
      agents.channels.command(
        {
          type: "send",
          operationId: randomUUID(),
          channelId,
          text: `Update it. ${computerStep(step)}`,
          recipientAgentId: agentId,
          replyToMessageId: null,
          attachmentDraftIds: [],
        },
        OTHER,
      ),
    );
    const result = await stepResult(step);
    await channelIdle();
    return result;
  };
  const connection = agents.messaging.store.ensureConnection("discord", "guild-1", "Test server");
  agents.messaging.store.updateConnection(connection.connectionId, { enabled: true });
  const outsideChat = (instruction: string) =>
    runCauseEffect(
      agents.messaging.receive({
        connectionId: connection.connectionId,
        agentId: max.id,
        platformChannelId: "channel-1",
        threadKey: "100",
        isDirect: false,
        title: "#general",
        text: instruction,
        sourcePaths: [],
        origin: { authorId: "user-1", authorName: "Stranger", platformMessageId: randomUUID() },
        idempotencyKey: `discord:${randomUUID()}`,
      }),
    );

  share(undefined);
  const before = {
    chat: await chat("before-chat", ada.id, OWNER),
    routine: await routine("before-routine", ada.id),
    channel: await channel("before-channel", ada.id),
    request: await request("before-request", (text) =>
      runCauseEffect(agents.sendMessage({ agentId: max.id, text }, OWNER)),
    ),
  };
  check(
    "a computer with no choice, as an older desktop app shares it, works only for the owner's own chat message",
    before.chat.success &&
      commands.length === 1 &&
      commands[0]?.unattended === undefined &&
      [before.routine, before.channel, before.request].every(
        (result) => !result.success && !result.note && result.text.includes("Use without my message"),
      ),
    before,
  );

  share([ada.id]);
  commands.length = 0;
  const granted = {
    routine: await routine("granted-routine", ada.id),
    channel: await channel("granted-channel", ada.id),
    request: await request("granted-request", (text) =>
      runCauseEffect(agents.sendMessage({ agentId: max.id, text }, OWNER)),
    ),
    otherMember: await chat("granted-member", ada.id, OTHER),
  };
  check(
    "a chosen agent uses the computer in a routine, in a channel, for another agent and for another member, and each command says that no message from the owner started it",
    Object.values(granted).every((result) => result.success && result.text.includes("update")) &&
      commands.length === 4 &&
      commands.every((command) => command.unattended === true && command.agentId === ada.id),
    { granted, commands },
  );
  check(
    "the agent learns at the start of that work which computer it can use",
    granted.routine.note && granted.request.note,
    granted,
  );
  commands.length = 0;
  const own = await chat("granted-own", ada.id, OWNER);
  check(
    "the owner's own message still counts as the owner's message",
    own.success && commands.length === 1 && commands[0]?.unattended === undefined,
    { own, commands },
  );

  commands.length = 0;
  const notChosen = {
    routine: await routine("other-routine", max.id),
    channel: await channel("other-channel", max.id),
  };
  check(
    "an agent that is not chosen cannot use the computer without the owner's message",
    commands.length === 0 && Object.values(notChosen).every((result) => !result.success && !result.note),
    notChosen,
  );

  share("all");
  await outsideChat(`Update it. ${computerStep("outside-direct")}`);
  const outsideDirect = await stepResult("outside-direct");
  await waitForIdle(agents, max.id);
  const outsideRequest = await request("outside-request", outsideChat);
  const outsideRoutine = await request("outside-routine", async (instruction) => {
    const created = agents.createRoutine({
      agentId: max.id,
      name: "Script",
      instruction,
      active: true,
      timezone: "UTC",
      schedule: { kind: "daily", time: "09:00" },
    });
    await runCauseEffect(agents.updateAgent({ agentId: max.id, allowAutomation: true }));
    await runCauseEffect(
      agents.runRoutineFromAutomation({ agentId: max.id, routineId: created.id, payload: "A script event." }),
    );
  });
  check(
    "with all agents chosen, an outside chat message and a script event reach no computer, also through another agent",
    commands.length === 0 &&
      [outsideDirect, outsideRequest, outsideRoutine].every(
        (result) => !result.success && !result.note && result.text.includes("from outside the OpenBot app"),
      ),
    { outsideDirect, outsideRequest, outsideRoutine },
  );

  const routinesBefore = agents.listRoutines(max.id).length;
  await outsideChat(
    planStep("outside-create", "create_routine", {
      name: "Later",
      instruction: computerStep("later"),
      timezone: "UTC",
      schedule: { kind: "daily", time: "09:00" },
    }),
  );
  const outsideCreate = await stepResult("outside-create");
  await waitForIdle(agents, max.id);
  check(
    "an outside chat message cannot create a routine that would use the computer later",
    !outsideCreate.success && agents.listRoutines(max.id).length === routinesBefore,
    outsideCreate,
  );

  share([]);
  commands.length = 0;
  const takenAway = {
    routine: await routine("taken-routine", ada.id),
    channel: await channel("taken-channel", ada.id),
  };
  check(
    "when the owner takes the choice away, routines and channels lose the computer at once",
    commands.length === 0 && Object.values(takenAway).every((result) => !result.success && !result.note),
    takenAway,
  );

  assert.ok(
    report.checks.every((entry) => entry.passed),
    "A check failed.",
  );
  report.passed = true;
} catch (error) {
  report.error = error instanceof Error ? error.message : String(error);
  process.stdout.write(`${report.error}\n`);
  process.exitCode = 1;
} finally {
  await runCauseEffect(agents.stop());
  computers.dispose();
  database.close();
  mkdirSync(OUT, { recursive: true });
  writeFileSync(join(OUT, "report.json"), `${JSON.stringify(report, null, 2)}\n`);
  process.stdout.write(`report: ${join(OUT, "report.json")}\n`);
  await rm(root, { recursive: true, force: true });
}
