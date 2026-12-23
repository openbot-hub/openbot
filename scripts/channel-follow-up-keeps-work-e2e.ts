import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { mkdirSync, writeFileSync } from "node:fs";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import type { AgentSummary, ChannelTask } from "@openbot/contracts/ipc";
import { type DynamicRecord, isDynamicRecord } from "@openbot/contracts/runtime-values";
import { Effect } from "effect";
import { ChannelImages } from "../src/backend/channel-images";
import { ChannelService } from "../src/backend/channel-service";
import { runCauseEffect } from "../src/backend/effect-boundary";
import { MailboxStore } from "../src/backend/mailbox-store";
import { OpenBotDatabase } from "../src/backend/openbot-database";

const OUT = resolve(import.meta.dirname, "../.openbot-build/channel-follow-up-keeps-work-e2e");
const PERSON = { id: "member-e2e", name: "Owner" };
const WAIT_MS = 10_000;
const STATUS = "What is the status?";
const OPEN_PARTS_NOTE = "This message came while members still work on parts that you gave them.";
const RESUMED_NOTE = "The sub-tasks that this assignment waited for have ended.";
const PARENT_CHANGED = "The parent request changed.";

const agent = (id: string, name: string): AgentSummary => ({
  id,
  name,
  title: "",
  description: "",
  notifications: false,
  provider: "codex",
  model: "gpt-5.5",
  reasoningEffort: "medium",
  threadId: null,
  workspacePath: "/workspace",
  preview: "",
  updatedAt: null,
  avatarSeed: id,
  avatarHue: null,
  avatarUrl: null,
});
const lead = agent("agent-lead", "Lead");
const ana = agent("agent-ana", "Ana");
const ben = agent("agent-ben", "Ben");
const cleo = agent("agent-cleo", "Cleo");
const agents = [lead, ana, ben, cleo];

async function until<T>(read: () => T | undefined, what: string): Promise<T> {
  const deadline = Date.now() + WAIT_MS;
  for (;;) {
    const value = read();
    if (value !== undefined) return value;
    if (Date.now() > deadline) throw new Error(`Timed out: ${what}`);
    await new Promise((done) => setImmediate(done));
  }
}

async function openChannel() {
  const directory = await mkdtemp(join(tmpdir(), "openbot-channel-follow-up-work-"));
  const database = new OpenBotDatabase(directory);
  await Effect.runPromise(database.initialize());
  const mailbox = new MailboxStore(directory, join(directory, "shared"), database);
  const channelId = randomUUID();
  const interrupted: string[] = [];
  const steered: string[] = [];
  let routingAnswer = "";
  let leadBusy = false;
  let steers = false;
  const connect = () =>
    new ChannelService(database, mailbox, new ChannelImages(join(directory, "channel-images")), {
      agents: () => agents,
      generate: () => Effect.sync(() => routingAnswer),
      schedule: () => {},
      interrupt: (agentId) => Effect.sync(() => void interrupted.push(agentId)),
      busy: (agentId) => leadBusy && agentId === lead.id,
      steer: (_agentId, _threadId, _turnId, _messageId, text) =>
        Effect.sync(() => {
          if (!steers) return "rejected";
          steered.push(text);
          return "accepted";
        }),
      changed: () => {},
      error: (error) => {
        throw error;
      },
    });
  let service = connect();

  const send = (text: string, options: { recipientAgentId?: string; replyToMessageId?: string } = {}) =>
    runCauseEffect(
      service.command(
        {
          type: "send",
          operationId: randomUUID(),
          channelId,
          text,
          recipientAgentId: options.recipientAgentId ?? null,
          replyToMessageId: options.replyToMessageId ?? null,
          attachmentDraftIds: [],
        },
        PERSON,
      ),
    );
  const control = (type: "stop" | "resume", taskId: string) =>
    runCauseEffect(
      service.command({ type, operationId: randomUUID(), channelId, taskId, recipientAgentId: null }, PERSON),
    );
  const task = (taskId: string): ChannelTask => {
    const found = service.store.tasks(channelId).find((item) => item.id === taskId);
    assert.ok(found, "The task is gone.");
    return found;
  };
  const waitingStart = (member: AgentSummary) =>
    service.store
      .assignments(channelId)
      .find(
        (item) =>
          item.agentId === member.id &&
          item.deliveryId !== null &&
          item.turnId === null &&
          (item.state === "starting" || item.state === "queued"),
      );
  const start = async (member: AgentSummary) => {
    const assignment = await until(() => waitingStart(member), `a turn of ${member.name}`);
    const { deliveryId, taskId } = assignment;
    assert.ok(deliveryId);
    const delivery = mailbox.getDelivery(deliveryId);
    assert.ok(delivery);
    const packet = await runCauseEffect(service.prepare(delivery));
    assert.ok(packet);
    const turnId = randomUUID();
    await Effect.runPromise(mailbox.markStarting(deliveryId));
    await Effect.runPromise(mailbox.markRunning(deliveryId, turnId));
    await runCauseEffect(service.accepted(deliveryId, packet.threadId, turnId));
    const call = async (name: string, args: DynamicRecord) => {
      const answer = await runCauseEffect(service.tool(channelId, member.id, turnId, randomUUID(), name, args));
      assert.ok(isDynamicRecord(answer));
      return answer;
    };
    const assign = async (to: AgentSummary, text: string, dependencies: string[] = []) => {
      const answer = await call("channel_assign", {
        recipientAgentId: to.id,
        task: text,
        expectedResult: "A short text.",
        sourceMessageIds: [task(taskId).requestMessageId],
        dependencies,
      });
      assert.equal(answer.accepted, true, `The part "${text}" was refused.`);
      return String(answer.taskId);
    };
    const end = async (result?: string, status: "completed" | "failed" = "completed") => {
      if (result !== undefined)
        assert.equal((await call("channel_result", { text: result })).accepted, true, `"${result}" was refused.`);
      await Effect.runPromise(mailbox.markTerminal(deliveryId, status));
      service.event({
        type: "turn-completed",
        agentId: member.id,
        threadId: packet.threadId,
        turnId,
        status,
      });
      await until(
        () =>
          service.store
            .assignments(channelId)
            .find((item) => item.id === assignment.id && item.state !== "running" && item.state !== "starting"),
        `the end of a turn of ${member.name}`,
      );
    };
    return { text: packet.text, taskId, call, assign, end };
  };

  await runCauseEffect(
    service.command(
      {
        type: "save",
        operationId: randomUUID(),
        channelId,
        draft: {
          name: "Team",
          title: "Prepare the report",
          instructions: "",
          members: agents.map((item) => ({ agentId: item.id })),
          leadAgentId: lead.id,
        },
      },
      PERSON,
    ),
  );
  await send("Prepare the report with Ana and Ben.", { recipientAgentId: lead.id });
  const first = await start(lead);
  const rootId = first.taskId;
  const requestId = task(rootId).requestMessageId;

  return {
    rootId,
    first,
    interrupted,
    steered,
    task,
    start,
    control,
    starts: (member: AgentSummary) => waitingStart(member) !== undefined,
    reply: (text: string) => send(text, { replyToMessageId: requestId }),
    send,
    routed: (text: string) => {
      routingAnswer = JSON.stringify({ taskId: rootId });
      return send(text);
    },
    replyTo: (messageId: string, text: string) => send(text, { replyToMessageId: messageId }),
    routedTo: (taskId: string, text: string) => {
      routingAnswer = JSON.stringify({ taskId });
      return send(text);
    },
    waitsForRetry: (taskId: string) => {
      const retried = task(taskId);
      service.store.update(service.store.get(channelId), {
        tasks: [
          {
            ...retried,
            state: "waiting",
            revision: retried.revision + 1,
            retry: { attempt: 1, limit: 3, at: Date.now() + 600_000 },
          },
        ],
        assignments: service.store
          .assignments(channelId)
          .filter((item) => item.taskId === taskId)
          .map((item) => ({ ...item, state: "failed" as const })),
      });
    },
    pauseRetry: (taskId: string) =>
      runCauseEffect(
        service.command(
          { type: "pause-retry", operationId: randomUUID(), channelId, taskId, revision: task(taskId).revision },
          PERSON,
        ),
      ),
    setRetryToWait: () =>
      runCauseEffect(
        service.command({ type: "set-retry", operationId: randomUUID(), channelId, rule: "wait" }, PERSON),
      ),
    waits: () => service.taskWaits(channelId, service.store.tasks(channelId)).map(({ reason }) => reason),
    holdLead: () => {
      leadBusy = true;
    },
    steerTurns: () => {
      steers = true;
    },
    restart: async () => {
      await Effect.runPromise(service.stop());
      leadBusy = false;
      service = connect();
      await runCauseEffect(service.wake());
    },
    seen: () =>
      service.store
        .withSeenDependencies(channelId, service.store.tasks(channelId))
        .flatMap(({ seenDependencies = [] }) => seenDependencies),
    messageId: (text: string) => {
      const found = service.store.messages(channelId, undefined, 100).find((item) => item.message.text === text);
      assert.ok(found, `The message "${text}" is not in the channel.`);
      return found.id;
    },
    shows: (text: string) =>
      service.store.messages(channelId, undefined, 100).some((item) => item.message.text === text),
    close: async () => {
      await Effect.runPromise(service.stop());
      database.close();
      await rm(directory, { recursive: true, force: true });
    },
  };
}

type Channel = Awaited<ReturnType<typeof openChannel>>;

async function twoParts(channel: Channel) {
  const anaTaskId = await channel.first.assign(ana, "Write the text.");
  const benTaskId = await channel.first.assign(ben, "Check the numbers.");
  await channel.first.end();
  return { anaTaskId, benTaskId, anaTurn: await channel.start(ana), benTurn: await channel.start(ben) };
}

async function finish(channel: Channel, results: readonly string[]) {
  const last = await channel.start(lead);
  assert.equal(last.taskId, channel.rootId);
  assert.ok(last.text.includes(RESUMED_NOTE), "The lead does not know that the parts ended.");
  assert.equal(last.text.includes(OPEN_PARTS_NOTE), false, "The last turn says that parts are open.");
  for (const result of results) assert.ok(last.text.includes(result), `The lead did not get "${result}".`);
  await last.end("The report is ready.");
  assert.equal(channel.task(channel.rootId).state, "completed");
}

const answersWhileTwoMembersWork = (ask: "reply" | "routed") => async (channel: Channel) => {
  const { anaTaskId, benTaskId, anaTurn, benTurn } = await twoParts(channel);
  await channel[ask](STATUS);
  const answer = await channel.start(lead);
  assert.equal(answer.taskId, channel.rootId);
  assert.ok(answer.text.includes(OPEN_PARTS_NOTE), "The lead does not know that the parts go on.");
  assert.deepEqual(channel.interrupted, [], "The follow-up stopped a member.");
  assert.equal(channel.task(anaTaskId).state, "running");
  assert.equal(channel.task(benTaskId).state, "running");
  await answer.end("Ana and Ben still work.");
  assert.ok(channel.shows("Ana and Ben still work."), "The answer does not show.");
  assert.equal(channel.task(channel.rootId).state, "waiting");
  await anaTurn.end("The text is written.");
  assert.equal(channel.task(channel.rootId).state, "waiting");
  assert.equal(channel.starts(lead), false, "The lead started before the last part ended.");
  await benTurn.end("The numbers are correct.");
  await finish(channel, ["The numbers are correct."]);
};

const cases: Record<string, (channel: Channel) => Promise<void>> = {
  directStatusQuestion: answersWhileTwoMembersWork("reply"),
  routedStatusQuestion: answersWhileTwoMembersWork("routed"),
  partEndsDuringTheAnswer: async (channel) => {
    const { anaTurn, benTurn } = await twoParts(channel);
    await anaTurn.end("The text is written.");
    await channel.reply(STATUS);
    const answer = await channel.start(lead);
    await benTurn.end("The numbers are correct.");
    await answer.end("Ben still works.");
    await finish(channel, ["The numbers are correct."]);
  },
  correctionGivesNewWork: async (channel) => {
    const { anaTurn, benTurn } = await twoParts(channel);
    await channel.reply("Instead, write it in French.");
    const answer = await channel.start(lead);
    const newTaskId = await answer.assign(ana, "Write the text in French.");
    const early = await answer.call("channel_result", { text: "Done." });
    assert.equal(early.accepted, false, "A result came before the new part ended.");
    await answer.end();
    await anaTurn.end("The English text.");
    await benTurn.end("The numbers are correct.");
    assert.equal(channel.task(channel.rootId).state, "waiting");
    const again = await channel.start(ana);
    assert.equal(again.taskId, newTaskId);
    await again.end("Le texte.");
    await finish(channel, ["Le texte."]);
  },
  secondFollowUp: async (channel) => {
    const { anaTurn, benTurn } = await twoParts(channel);
    for (const text of ["Ana and Ben work.", "Ana and Ben work on."]) {
      await channel.reply(STATUS);
      await (await channel.start(lead)).end(text);
      assert.equal(channel.task(channel.rootId).state, "waiting");
    }
    await anaTurn.end("The text is written.");
    await benTurn.end("The numbers are correct.");
    await finish(channel, ["The text is written."]);
  },
  stopOnePartAfterTheAnswer: async (channel) => {
    const { benTaskId, anaTurn } = await twoParts(channel);
    await channel.reply(STATUS);
    await (await channel.start(lead)).end("Both work.");
    await channel.control("stop", benTaskId);
    assert.deepEqual(channel.interrupted, [ben.id]);
    await anaTurn.end("The text is written.");
    assert.equal(channel.task(benTaskId).state, "paused");
    await finish(channel, ["The text is written."]);
  },
  leadStopsThePartsForThePerson: async (channel) => {
    const { anaTaskId, benTaskId } = await twoParts(channel);
    await channel.reply("Stop. Do not send the emails.");
    const answer = await channel.start(lead);
    assert.ok(answer.text.includes("channel_cancel"), "The packet does not tell the lead how to stop a part.");
    const whole = await answer.call("channel_cancel", { taskId: channel.rootId });
    assert.equal(whole.accepted, false, "The lead cancelled its own current task.");
    for (const taskId of [anaTaskId, benTaskId]) {
      const cancelled = await answer.call("channel_cancel", { taskId });
      assert.equal(cancelled.accepted, true, String(cancelled.reason));
      assert.equal(channel.task(taskId).state, "cancelled");
    }
    assert.deepEqual([...channel.interrupted].sort(), [ana.id, ben.id]);
    const again = await answer.call("channel_cancel", { taskId: anaTaskId });
    assert.equal(again.accepted, false, "A part that ended was cancelled again.");
    await answer.end("I stopped both parts.");
    assert.equal(channel.task(channel.rootId).state, "completed");
  },
  leadStopsOnlyTheOutdatedPart: async (channel) => {
    const { benTaskId, anaTurn } = await twoParts(channel);
    await channel.reply("Instead of the numbers of Ben, use 5.");
    const answer = await channel.start(lead);
    assert.equal((await answer.call("channel_cancel", { taskId: benTaskId })).accepted, true);
    assert.deepEqual(channel.interrupted, [ben.id]);
    await answer.end("I use 5. Ana still works.");
    assert.equal(channel.task(channel.rootId).state, "waiting");
    assert.deepEqual(channel.seen(), [benTaskId], "The waiting list still shows the cancelled part.");
    await anaTurn.end("The text is written.");
    await finish(channel, ["The text is written."]);
  },
  aPartThatAnotherPartWaitsFor: async (channel) => {
    const anaTaskId = await channel.first.assign(ana, "Write the text.");
    const benTaskId = await channel.first.assign(ben, "Check the text.", [anaTaskId]);
    await channel.first.end();
    await channel.start(ana);
    await channel.reply("Stop the text.");
    const answer = await channel.start(lead);
    const refused = await answer.call("channel_cancel", { taskId: anaTaskId });
    assert.equal(refused.accepted, false, "The part that waits would wait with no end.");
    assert.ok(String(refused.reason).includes(benTaskId));
    for (const taskId of [benTaskId, anaTaskId])
      assert.equal((await answer.call("channel_cancel", { taskId })).accepted, true);
    await answer.end("Stopped.");
    assert.equal(channel.task(channel.rootId).state, "completed");
  },
  stopTheOldPartAfterACorrection: async (channel) => {
    const { benTaskId, anaTurn } = await twoParts(channel);
    await channel.reply("Instead of the numbers of Ben, use the ones of Cleo.");
    const answer = await channel.start(lead);
    const cleoTaskId = await answer.assign(cleo, "Check the numbers.");
    await answer.end();
    await channel.control("stop", benTaskId);
    await anaTurn.end("The text is written.");
    const cleoTurn = await channel.start(cleo);
    assert.equal(cleoTurn.taskId, cleoTaskId);
    assert.equal(channel.task(channel.rootId).state, "waiting");
    await cleoTurn.end("The numbers of Cleo.");
    await finish(channel, ["The numbers of Cleo."]);
    assert.equal(channel.task(benTaskId).state, "paused");
  },
  stopTheLastOldPart: async (channel) => {
    const { benTaskId, anaTurn } = await twoParts(channel);
    await channel.reply("Go without the numbers.");
    await (await channel.start(lead)).end("Ana still works.");
    await anaTurn.end("The text is written.");
    assert.equal(channel.task(channel.rootId).state, "waiting");
    await channel.control("stop", benTaskId);
    await finish(channel, ["The text is written."]);
  },
  stopAnOldPartDuringTheAnswer: async (channel) => {
    const { benTaskId, anaTurn } = await twoParts(channel);
    await anaTurn.end("The text is written.");
    await channel.reply(STATUS);
    const answer = await channel.start(lead);
    await channel.control("stop", benTaskId);
    await answer.end("Ben still works.");
    const last = await channel.start(lead);
    await last.end("The report has no numbers.");
    assert.equal(channel.task(channel.rootId).state, "completed");
    assert.equal(channel.starts(lead), false);
  },
  continueAStoppedPartBeforeTheEnd: async (channel) => {
    const { benTaskId, anaTurn, benTurn } = await twoParts(channel);
    await channel.reply(STATUS);
    await (await channel.start(lead)).end("Both work.");
    await channel.control("stop", benTaskId);
    await benTurn.end();
    await channel.control("resume", benTaskId);
    const again = await channel.start(ben);
    await anaTurn.end("The text is written.");
    assert.equal(channel.task(channel.rootId).state, "waiting", "The lead does not wait for the continued part.");
    await again.end("The numbers are correct.");
    await finish(channel, ["The numbers are correct."]);
  },
  continueAStoppedPartAfterTheEnd: async (channel) => {
    const { benTaskId, anaTurn, benTurn } = await twoParts(channel);
    await channel.reply(STATUS);
    await (await channel.start(lead)).end("Both work.");
    await channel.control("stop", benTaskId);
    await benTurn.end();
    await anaTurn.end("The text is written.");
    await (await channel.start(lead)).end("The report has no numbers.");
    assert.equal(channel.task(channel.rootId).state, "completed");
    await channel.control("resume", benTaskId);
    const again = await channel.start(ben);
    await again.assign(cleo, "Add the numbers.");
    await again.end();
    const cleoTurn = await channel.start(cleo);
    assert.equal(channel.task(channel.rootId).state, "completed", "The lead started before the part ended.");
    await cleoTurn.end("The sum is 5.");
    await (await channel.start(ben)).end("The numbers are correct.");
    await finish(channel, ["The numbers are correct."]);
    assert.equal(channel.starts(lead), false);
  },
  pauseTheRetryOfTheLastOldPart: async (channel) => {
    const { benTaskId, anaTurn } = await twoParts(channel);
    await channel.reply(STATUS);
    await (await channel.start(lead)).end("Both work.");
    await anaTurn.end("The text is written.");
    channel.waitsForRetry(benTaskId);
    await channel.pauseRetry(benTaskId);
    await finish(channel, ["The text is written."]);
  },
  turnOffTheRetryOfTheLastOldPart: async (channel) => {
    const { benTaskId, anaTurn } = await twoParts(channel);
    await channel.reply(STATUS);
    await (await channel.start(lead)).end("Both work.");
    await anaTurn.end("The text is written.");
    channel.waitsForRetry(benTaskId);
    await channel.setRetryToWait();
    await finish(channel, ["The text is written."]);
  },
  stoppedPartWithItsOwnNewerRequestHolds: async (channel) => {
    const { benTaskId, anaTurn, benTurn } = await twoParts(channel);
    await benTurn.call("channel_result", { text: "Half of the numbers." });
    await channel.replyTo(channel.messageId("Half of the numbers."), "Also check the dates.");
    await benTurn.end();
    const again = await channel.start(ben);
    assert.equal(again.taskId, benTaskId);
    await channel.control("stop", benTaskId);
    await again.end();
    await anaTurn.end("The text is written.");
    assert.equal(channel.task(channel.rootId).state, "waiting", "The lead did not wait for Continue.");
    await channel.reply(STATUS);
    await (await channel.start(lead)).end("Ben is stopped.");
    assert.equal(channel.task(channel.rootId).state, "completed");
  },
  routedMessageContinuesAStoppedPart: async (channel) => {
    const { benTaskId, anaTurn, benTurn } = await twoParts(channel);
    await channel.reply(STATUS);
    await (await channel.start(lead)).end("Both work.");
    await channel.control("stop", benTaskId);
    await benTurn.end();
    await anaTurn.end("The text is written.");
    const answer = await channel.start(lead);
    await channel.routedTo(benTaskId, "Ben, check the numbers after all.");
    const again = await channel.start(ben);
    assert.equal(again.taskId, benTaskId);
    await answer.end("The report has no numbers.");
    assert.equal(channel.task(channel.rootId).state, "waiting", "The lead does not wait for the continued part.");
    await again.end("The numbers are correct.");
    await finish(channel, ["The numbers are correct."]);
  },
  questionToAFinishedPart: async (channel) => {
    const { anaTurn, benTurn } = await twoParts(channel);
    await anaTurn.end("The text is written.");
    await benTurn.end("The numbers are correct.");
    await finish(channel, ["The text is written."]);
    await channel.replyTo(channel.messageId("The text is written."), "Thanks. Which font did you use?");
    await (await channel.start(ana)).end("I used Inter.");
    assert.equal(channel.task(channel.rootId).state, "completed", "The lead started again on the finished request.");
    assert.equal(channel.starts(lead), false);
  },
  stopAndContinueAQuestionToAFinishedPart: async (channel) => {
    const { anaTaskId, anaTurn, benTurn } = await twoParts(channel);
    await anaTurn.end("The text is written.");
    await benTurn.end("The numbers are correct.");
    await finish(channel, ["The text is written."]);
    await channel.replyTo(channel.messageId("The text is written."), "Which font did you use?");
    const stopped = await channel.start(ana);
    await channel.control("stop", anaTaskId);
    await stopped.end();
    await channel.control("resume", anaTaskId);
    await (await channel.start(ana)).end("I used Inter.");
    assert.equal(channel.task(channel.rootId).state, "completed", "The lead started again on the finished request.");
    assert.equal(channel.starts(lead), false);
  },
  questionToAFinishedPartDuringTheLastTurn: async (channel) => {
    const { anaTurn, benTurn } = await twoParts(channel);
    await anaTurn.end("The text is written.");
    await benTurn.end("The numbers are correct.");
    const last = await channel.start(lead);
    await channel.replyTo(channel.messageId("The text is written."), "Which font did you use?");
    await last.end("The report is ready.");
    assert.ok(channel.shows("The report is ready."), "The last answer of the lead is lost.");
    await (await channel.start(ana)).end("I used Inter.");
    assert.equal(channel.task(channel.rootId).state, "completed");
    assert.equal(channel.starts(lead), false);
  },
  messageToAPartDuringTheFirstTurn: async (channel) => {
    const anaTaskId = await channel.first.assign(ana, "Write the text.");
    const anaTurn = await channel.start(ana);
    await anaTurn.call("channel_result", { text: "Half of the text." });
    await channel.replyTo(channel.messageId("Half of the text."), "Also add a title.");
    const early = await channel.first.call("channel_result", { text: "Done." });
    assert.equal(early.accepted, false, "The lead gave its result before the part ended.");
    await channel.first.end();
    await anaTurn.end();
    const again = await channel.start(ana);
    assert.equal(again.taskId, anaTaskId);
    await again.end("The text has a title.");
    await finish(channel, ["The text has a title."]);
  },
  stoppedPartOfTheSameRequestHolds: async (channel) => {
    const { benTaskId, anaTurn, benTurn } = await twoParts(channel);
    await channel.control("stop", benTaskId);
    await benTurn.end();
    await anaTurn.end("The text is written.");
    assert.equal(channel.task(channel.rootId).state, "waiting");
    await channel.control("resume", benTaskId);
    await (await channel.start(ben)).end("The numbers are correct.");
    await finish(channel, ["The numbers are correct."]);
  },
  stoppedPartDoesNotHoldTheTask: async (channel) => {
    const { benTaskId, anaTurn } = await twoParts(channel);
    await channel.control("stop", benTaskId);
    await anaTurn.end("The text is written.");
    await channel.reply("Go without the numbers.");
    const answer = await channel.start(lead);
    assert.equal(answer.text.includes(OPEN_PARTS_NOTE), false, "The packet says that a stopped part goes on.");
    assert.equal(channel.task(benTaskId).error, PARENT_CHANGED);
    await answer.end("The report has no numbers.");
    assert.equal(channel.task(channel.rootId).state, "completed");
  },
  stoppedPartBesideRunningPart: async (channel) => {
    const { benTaskId, anaTurn } = await twoParts(channel);
    await channel.control("stop", benTaskId);
    await channel.reply(STATUS);
    await (await channel.start(lead)).end("Ana still works.");
    assert.equal(channel.task(channel.rootId).state, "waiting");
    await anaTurn.end("The text is written.");
    await finish(channel, ["The text is written."]);
  },
  failedReplyBesideRunningPart: async (channel) => {
    await channel.first.assign(ana, "Write the title.");
    await channel.first.end();
    await (await channel.start(ana)).end("The title is ready.");
    const second = await channel.start(lead);
    const asked = await second.call("channel_reply", {
      messageId: channel.messageId("The title is ready."),
      text: "Is the title final?",
    });
    assert.equal(asked.accepted, true, String(asked.reason));
    await second.assign(ben, "Check the numbers.");
    await second.end();
    const benTurn = await channel.start(ben);
    const replyTurn = await channel.start(ana);
    await replyTurn.end(undefined, "failed");
    assert.equal(channel.task(replyTurn.taskId).state, "failed");
    await channel.reply(STATUS);
    await (await channel.start(lead)).end("Ben still works.");
    assert.equal(channel.task(channel.rootId).state, "waiting");
    assert.equal(channel.task(replyTurn.taskId).state, "failed", "The follow-up changed the failed reply.");
    await benTurn.end("The numbers are correct.");
    await finish(channel, ["The numbers are correct."]);
  },
  continueStillWaitsForTheParts: async (channel) => {
    const { anaTaskId, benTaskId, anaTurn, benTurn } = await twoParts(channel);
    await channel.reply(STATUS);
    await (await channel.start(lead)).end("Both work.");
    await channel.control("stop", channel.rootId);
    assert.equal(channel.task(anaTaskId).state, "paused");
    await anaTurn.end();
    await benTurn.end();
    await channel.control("resume", channel.rootId);
    assert.equal((await channel.start(ana)).taskId, anaTaskId);
    assert.equal((await channel.start(ben)).taskId, benTaskId);
    assert.equal(channel.task(channel.rootId).state, "queued");
    assert.equal(channel.starts(lead), false, "Continue started the lead before its parts ended.");
  },
  steeredFollowUp: async (channel) => {
    const anaTaskId = await channel.first.assign(ana, "Write the text.");
    const anaTurn = await channel.start(ana);
    channel.steerTurns();
    await channel.reply(STATUS);
    const [text] = channel.steered;
    assert.ok(text?.includes(OPEN_PARTS_NOTE), "The running lead does not know that the part goes on.");
    assert.deepEqual(channel.interrupted, []);
    await channel.first.end("Ana still works.");
    assert.equal(channel.task(anaTaskId).state, "running");
    assert.equal(channel.task(channel.rootId).state, "waiting");
    await anaTurn.end("The text is written.");
    await finish(channel, ["The text is written."]);
  },
  continueAfterASteeredFollowUp: async (channel) => {
    const anaTaskId = await channel.first.assign(ana, "Write the text.");
    const anaTurn = await channel.start(ana);
    channel.steerTurns();
    await channel.reply(STATUS);
    await channel.first.end("Ana still works.");
    await channel.control("stop", channel.rootId);
    await anaTurn.end();
    await channel.control("resume", channel.rootId);
    assert.equal((await channel.start(ana)).taskId, anaTaskId);
    assert.equal(channel.task(channel.rootId).state, "queued");
    assert.equal(channel.starts(lead), false, "Continue made the lead answer the same follow-up again.");
  },
  twoLeadsOfOneRequest: async (channel) => {
    await channel.first.end("Hello.");
    await channel.send("@Lead @Ana prepare your half of the report.");
    const owners = [await channel.start(lead), await channel.start(ana)];
    for (const [index, owner] of owners.entries()) {
      await owner.assign(index === 0 ? ben : cleo, "Check the numbers.");
      await owner.end();
    }
    const parts = [await channel.start(ben), await channel.start(cleo)];
    await channel.send("Also, add the prices.");
    const answers = [await channel.start(lead), await channel.start(ana)];
    assert.deepEqual(channel.interrupted, [], "The follow-up stopped a member.");
    for (const [index, answer] of answers.entries()) {
      assert.equal(answer.taskId, owners[index]?.taskId);
      assert.ok(answer.text.includes(OPEN_PARTS_NOTE));
      await answer.end("I add the prices.");
      assert.equal(channel.task(answer.taskId).state, "waiting");
    }
    for (const part of parts) await part.end("The numbers are correct.");
    for (const member of [lead, ana]) {
      const last = await channel.start(member);
      await last.end("My half is ready.");
      assert.equal(channel.task(last.taskId).state, "completed");
    }
  },
  restartBeforeTheAnswer: async (channel) => {
    const { anaTaskId } = await twoParts(channel);
    channel.holdLead();
    await channel.reply(STATUS);
    assert.equal(channel.task(channel.rootId).state, "queued");
    assert.deepEqual(channel.waits(), ["agent-working"]);
    await channel.restart();
    const answer = await channel.start(lead);
    assert.ok(answer.text.includes(OPEN_PARTS_NOTE));
    await answer.end("Both work.");
    assert.equal(channel.task(anaTaskId).state, "running");
    assert.equal(channel.task(channel.rootId).state, "waiting");
  },
};

const only = process.argv.slice(2);
const selected = Object.entries(cases).filter(([name]) => only.length === 0 || only.includes(name));
const results = await Promise.all(
  selected.map(async ([name, run]) => {
    const channel = await openChannel();
    try {
      await run(channel);
      return { name, passed: true };
    } catch (error) {
      return { name, passed: false, failure: error instanceof Error ? (error.stack ?? error.message) : String(error) };
    } finally {
      await channel.close();
    }
  }),
);
const report = { passed: results.length > 0 && results.every(({ passed }) => passed), results };
mkdirSync(OUT, { recursive: true });
writeFileSync(join(OUT, "report.json"), `${JSON.stringify(report, null, 2)}\n`);
process.stdout.write(`${JSON.stringify(report, null, 2)}\n`);
process.exitCode = report.passed ? 0 : 1;
