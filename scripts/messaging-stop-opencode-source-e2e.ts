import assert from "node:assert/strict";
import { existsSync, mkdirSync, writeFileSync } from "node:fs";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { AGENT_PROVIDERS } from "@openbot/contracts/ipc";
import type { MessagingActivity } from "../src/backend/messaging/messaging-threads";
import { idleAgentBrowser as browser, installFakeAgent } from "./provider-fakes/host";

const OUT = resolve(import.meta.dirname, "../.openbot-build/messaging-stop-opencode-source-e2e");
const REPORT = join(OUT, "report.json");
const OUTPUT_SKIPPED_AFTER_STOP_MS = 30_000;
const root = await mkdtemp(join(tmpdir(), "openbot-messaging-stop-opencode-"));
const userData = join(root, "user-data");
const home = join(root, "home");
const release = join(root, "release");
const executable = join(root, "opencode", "bin", "opencode");

process.env.HOME = home;
process.env.OPENBOT_OPENCODE_PATH = executable;
mkdirSync(home, { recursive: true });
mkdirSync(release, { recursive: true });

const { AgentService } = await import("../src/backend/agent-service");
const { AgentStore } = await import("../src/backend/agent-store");
const { runCauseEffect } = await import("../src/backend/effect-boundary");
const { MailboxStore } = await import("../src/backend/mailbox-store");
const { OpenBotDatabase } = await import("../src/backend/openbot-database");

const report: {
  results: Record<string, { started: string | null; finished: string | null }>;
  passed: boolean;
  unverified: string[];
} = {
  results: {},
  passed: false,
  unverified: ["The real OpenCode and the real Slack Web API: a fake agent and the poster's activity stand in."],
};

await installFakeAgent(executable, "opencode-stop-source", { FAKE_RELEASE: release });
const database = new OpenBotDatabase(userData);
const store = new AgentStore(userData, home, database);
const mailbox = new MailboxStore(userData, store.sharedRoot, store.database);
const agents = new AgentService({
  store,
  mailbox,
  browser,
  preferredProvider: "opencode",
  offProviders: AGENT_PROVIDERS.filter((provider) => provider !== "opencode"),
  finishCheck: false,
});
const activities: MessagingActivity[] = [];
agents.messaging.onActivity((activity) => activities.push(activity));
const messageOf = (activity: MessagingActivity) => activity.origin?.platformMessageId ?? null;

async function waitFor<T>(label: string, read: () => T | null | undefined | false, timeoutMs = 30_000): Promise<T> {
  const deadline = Date.now() + timeoutMs;
  for (;;) {
    const value = read();
    if (value) return value;
    if (Date.now() > deadline) throw new Error(`Timed out waiting for ${label}.`);
    await new Promise((done) => setTimeout(done, 25));
  }
}

try {
  await runCauseEffect(agents.initialize());
  const agent = await runCauseEffect(
    agents.createAgent({
      name: "Slack Helper",
      description: "Answers in Slack.",
      avatarSeed: "slack",
      avatarHue: null,
      initialMessage: "Hello.",
      provider: "opencode",
      model: "opencode/big-pickle",
    }),
  );
  const slack = agents.messaging.store.ensureConnection("slack", "T-stop-opencode-e2e", "Workspace");
  const request = async (place: string, action: string, name: string, authorId: string) => {
    const messageId = `${place}-${name}`;
    const received = await runCauseEffect(
      agents.messaging.receive({
        connectionId: slack.connectionId,
        agentId: agent.id,
        platformChannelId: "C-private",
        threadKey: place,
        isDirect: false,
        title: `#private · ${place}`,
        text: `REQUEST:${action}-${name}`,
        sourcePaths: [],
        origin: { authorId, authorName: authorId, platformMessageId: messageId },
        idempotencyKey: `slack:${messageId}`,
      }),
    );
    if (received.status !== "queued") throw new Error("The request was not queued.");
    const status = () => mailbox.getDelivery(received.deliveryId)?.delivery.status;
    if (action !== "hold") {
      await waitFor(`${messageId} to end`, () => status() === "completed");
      return;
    }
    await waitFor(`${messageId} to start its task`, () => status() === "running");
    await waitFor(`the task of ${messageId}`, () => existsSync(join(release, `${name}.started`)));
    assert.ok(await runCauseEffect(agents.messaging.stop(received.link.linkId, authorId)), "The stop found nothing.");
    await waitFor(`${messageId} to stop`, () => status() === "interrupted");
  };
  const resultOf = async (name: string) => {
    writeFileSync(join(release, name), "1");
    const finished = await waitFor(
      `the result of ${name}`,
      () => activities.find((activity) => activity.type === "finished" && activity.answer === `Result of ${name}.`),
      20_000,
    );
    const started = activities.find(
      (activity) => activity.type === "started" && finished.type === "finished" && activity.turnId === finished.turnId,
    );
    assert.ok(started, "The turn has a start.");
    report.results[name] = { started: messageOf(started), finished: messageOf(finished) };
    return report.results[name];
  };

  await request("older", "start", "build", "U-owner");
  await request("older", "hold", "other", "U-other");
  await request("alone", "answer", "question", "U-owner");
  await request("alone", "hold", "stopped", "U-owner");
  await new Promise((done) => setTimeout(done, OUTPUT_SKIPPED_AFTER_STOP_MS + 500));
  assert.deepEqual(
    await resultOf("build"),
    { started: "older-build", finished: "older-build" },
    "The background result of a request that nobody stopped did not reach its thread.",
  );
  assert.deepEqual(
    await resultOf("stopped"),
    { started: null, finished: null },
    "The background result of the stopped request reached the chat app.",
  );
  report.passed = true;
} finally {
  mkdirSync(OUT, { recursive: true });
  writeFileSync(REPORT, `${JSON.stringify(report, null, 2)}\n`);
  await runCauseEffect(agents.stop()).catch(() => undefined);
  database.close();
  await rm(root, { recursive: true, force: true });
}
process.stdout.write(`Messaging stop OpenCode source check passed. Report: ${REPORT}\n`);
process.exit(0);
