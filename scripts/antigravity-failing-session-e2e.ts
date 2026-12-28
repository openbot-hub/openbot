import assert from "node:assert/strict";
import { mkdirSync, writeFileSync } from "node:fs";
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { AGENT_PROVIDERS } from "@openbot/contracts/ipc";
import { readJsonLines } from "./complete-lines";
import { idleAgentBrowser, installFakeAgent } from "./provider-fakes/host";
import { isIdle, waitFor } from "./wait-for";

const OUT = resolve(import.meta.dirname, "../.openbot-build/antigravity-failing-session-e2e");
const root = await mkdtemp(join(tmpdir(), "openbot-antigravity-failing-session-"));
const userData = join(root, "user-data");
const home = join(root, "home");
const install = join(root, "antigravity");
const fakeAgy = join(install, "1.5.4", "bin", "antigravity");
const logPath = join(root, "agy.jsonl");

process.env.HOME = home;
process.env.GEMINI_HOME = join(home, ".gemini");
process.env.OPENBOT_ANTIGRAVITY_PATH = fakeAgy;
mkdirSync(home, { recursive: true });

const { AgentService } = await import("../src/backend/agent-service");
const { AgentStore } = await import("../src/backend/agent-store");
const { runCauseEffect } = await import("../src/backend/effect-boundary");
const { MailboxStore } = await import("../src/backend/mailbox-store");
const { OpenBotDatabase } = await import("../src/backend/openbot-database");

const PNG_PIXEL = "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==";

interface Prompt {
  sessionId: string;
  fail: boolean;
  text: string;
  images: number;
}

interface Step {
  text: string;
  status: string;
  error: string | null;
  sessions: string[];
  images: number[];
}

interface ThreadStep {
  text: string;
  outcome: string | null;
  error: string | null;
  link: string | null;
}

const VERIFICATION_LINK = "https://accounts.google.com/signin/continue?sarp=1&scc=1&plt=from-answer";

const report: { steps: Step[]; threadSteps: ThreadStep[]; passed: boolean; error?: string } = {
  steps: [],
  threadSteps: [],
  passed: false,
};

const prompts = () => readJsonLines<Prompt>(logPath);

await installFakeAgent(fakeAgy, "antigravity-failing-session", { FAKE_LOG: logPath });
const database = new OpenBotDatabase(userData);
const store = new AgentStore(userData, home, database);
const mailbox = new MailboxStore(userData, store.sharedRoot, store.database);
const agents = new AgentService({
  store,
  mailbox,
  browser: idleAgentBrowser,
  preferredProvider: "antigravity",
  offProviders: AGENT_PROVIDERS.filter((provider) => provider !== "antigravity"),
});

async function send(agentId: string, text: string, sourcePaths: string[] = []): Promise<Step> {
  const before = prompts().length;
  const attachments = await runCauseEffect(mailbox.prepareAttachments(sourcePaths));
  const receipt = await runCauseEffect(
    agents.sendMessage({ agentId, text, attachmentDraftIds: attachments.map((attachment) => attachment.id) }),
  );
  const deliveryId = receipt.deliveries[0]?.id;
  assert.ok(deliveryId, `${text}: the message has a delivery`);
  const status = await waitFor(`${text}: the message to end`, () => {
    const value = mailbox.getDelivery(deliveryId)?.delivery.status;
    return value === "completed" || value === "failed" || value === "interrupted" ? value : null;
  });
  await waitFor(`${text}: the queue to be idle`, () => isIdle(agents, agentId));
  const step: Step = {
    text,
    status,
    error: mailbox.getDelivery(deliveryId)?.delivery.error ?? null,
    sessions: prompts()
      .slice(before)
      .map((prompt) => prompt.sessionId),
    images: prompts()
      .slice(before)
      .map((prompt) => prompt.images),
  };
  report.steps.push(step);
  return step;
}

async function endedThread(agentId: string, taskId: string, text: string): Promise<ThreadStep> {
  const task = await waitFor(`${text}: the thread to end its turn`, () =>
    agents.listTasks(agentId).tasks.find(({ id, state, outcome }) => id === taskId && state === "idle" && outcome),
  );
  const step = { text, outcome: task.outcome, error: task.error, link: task.errorLink ?? null };
  report.threadSteps.push(step);
  return step;
}

async function sendInThread(agentId: string, taskId: string, text: string): Promise<ThreadStep> {
  await runCauseEffect(agents.sendMessage({ agentId, taskId, text }));
  return endedThread(agentId, taskId, text);
}

try {
  await runCauseEffect(agents.initialize());
  const agent = await runCauseEffect(
    agents.createAgent({
      name: "Failing session",
      description: "Checks a Gemini session that fails each turn.",
      avatarSeed: "failing-session",
      avatarHue: null,
      provider: "antigravity",
      model: "gemini-flash",
      initialMessage: "Remember the word PELICAN.",
    }),
  );
  await waitFor("the first turn", () => isIdle(agents, agent.id));
  const first = prompts()[0]?.sessionId;
  assert.ok(first, "The first turn ran on a session.");

  const once = await send(agent.id, "FAIL once");
  assert.equal(once.status, "failed", "A prompt with FAIL fails its turn.");
  const answered = await send(agent.id, "Hello.");
  assert.equal(answered.status, "completed", "The next prompt answers.");
  assert.deepEqual([...once.sessions, ...answered.sessions], [first, first], "One failed turn keeps the session.");

  const picture = join(root, "picture.png");
  await writeFile(picture, Buffer.from(PNG_PIXEL, "base64"));
  const failedA = await send(agent.id, "FAIL two");
  const failedB = await send(agent.id, "FAIL three", [picture]);
  assert.deepEqual(failedB.images, [1], "The failed message sends its picture.");
  assert.deepEqual([failedA.status, failedB.status], ["failed", "failed"], "Both turns fail.");
  assert.deepEqual(
    [...failedA.sessions, ...failedB.sessions],
    [first, first],
    "A completed turn resets the count: both failed turns ran on the first session.",
  );

  const recovered = await send(agent.id, "Are you there?");
  assert.equal(recovered.status, "completed", `The next message answers: ${recovered.error ?? ""}`);
  const next = recovered.sessions[0];
  assert.ok(next && next !== first, "The next message runs on a new session.");
  const handoff = prompts().find((prompt) => prompt.sessionId === next)?.text ?? "";
  assert.ok(handoff.includes("PELICAN"), "The new session gets the conversation so far.");
  assert.deepEqual(recovered.images, [1], "The new session gets the picture of the failed message.");
  const later = await send(agent.id, "And now?");
  assert.deepEqual(later.images, [0], "The picture is sent to the new session only once.");

  const thread = await runCauseEffect(agents.startTask({ agentId: agent.id, text: "VERIFY-LINK" }));
  const verify = await endedThread(agent.id, thread.id, "VERIFY-LINK");
  assert.equal(verify.outcome, "failed", "Google's account check fails the turn of the thread.");
  assert.match(verify.error ?? "", /^Google must verify your account/u, "The thread says that Google must verify.");
  assert.equal(verify.link, VERIFICATION_LINK, "The thread keeps Google's link with its error.");
  const answeredThread = await sendInThread(agent.id, thread.id, "Hello again.");
  assert.deepEqual(
    [answeredThread.outcome, answeredThread.error, answeredThread.link],
    ["completed", null, null],
    "The link goes away when the thread answers again.",
  );
  await sendInThread(agent.id, thread.id, "VERIFY-LINK again");
  const bare = await sendInThread(agent.id, thread.id, "VERIFY-BARE");
  assert.equal(bare.error, verify.error, "The next account check has the same text.");
  assert.equal(bare.link, null, "A failure with no link does not keep the link of an earlier failure.");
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
