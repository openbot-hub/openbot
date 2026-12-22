import assert from "node:assert/strict";
import { EventEmitter, on, once } from "node:events";
import { mkdir, writeFile } from "node:fs/promises";
import { join, resolve } from "node:path";
import { agentProviderDescriptor } from "@openbot/contracts/agent-providers";
import type { AgentPromptQuestion, AgentSummary, VoiceLiveEvent } from "@openbot/contracts/ipc";
import { sourceText } from "@openbot/i18n/source";
import { redactSecrets } from "@openbot/logging";
import { Deferred, Effect, Schema } from "effect";
import { LiveVoice, type LiveVoiceRelayed, type LiveVoiceReply } from "../src/backend/agent/live-voice";
import type { AgentClient, DiagnosticOrigin } from "../src/backend/agent-client";
import { redactMcpValues } from "../src/backend/mcp-redaction";
import {
  type AppServerNotification,
  type AppServerRequest,
  getRecord,
  getString,
  isRecord,
  type RequestId,
  type ResponseDecoder,
} from "../src/backend/protocol";
import { ProviderClientOperationError } from "../src/backend/provider-client-effects";

const OUT = resolve(import.meta.dirname, "../.openbot-build/live-voice-context-request-e2e");
const THREAD = "voice";
const decodeQuotedAnswer = Schema.decodeUnknownSync(Schema.fromJsonString(Schema.String));

const agent = {
  id: "voice-context-agent",
  name: "Voice context",
  title: "",
  description: "",
  notifications: false,
  provider: "codex",
  model: "gpt-5.5",
  reasoningEffort: "low",
  threadId: "voice-context-chat",
  workspacePath: "",
  preview: "",
  updatedAt: null,
  avatarSeed: "voice-context",
  avatarHue: null,
  avatarUrl: null,
} satisfies AgentSummary;

const RELAY_CONTEXT_COPY =
  "# AGENTS.md instructions for /Users/example\n\n<INSTRUCTIONS>\nAlways answer in short sentences.\n" +
  "</INSTRUCTIONS>\n<environment_context>\n  <cwd>/var/folders/openbot-profile-x</cwd>\n  <shell>zsh</sh";

interface ClientEvents {
  notification: [AppServerNotification];
  request: [AppServerRequest];
  exit: [Error];
  diagnostic: [string, DiagnosticOrigin?];
  speech: [string];
  interrupt: [string];
  delivery: [LiveVoiceRelayed];
  stopping: [];
  speechWaiting: [];
}

interface CodexVoiceConfig {
  readonly model_provider?: string;
  readonly model_providers?: {
    readonly gateway: { readonly base_url: string; readonly requires_openai_auth: boolean };
  };
  readonly experimental_realtime_ws_base_url?: string;
}

class VoiceServer extends EventEmitter<ClientEvents> implements AgentClient {
  readonly provider = "codex";
  running = false;
  readonly spoken: string[] = [];
  readonly answers: string[] = [];
  readonly interrupted: string[] = [];
  readonly stopAllowed = Deferred.makeUnsafe<void>();
  threadConfig: ReturnType<typeof getRecord> | null = null;
  threadModel: string | null = null;
  codexConfig: CodexVoiceConfig = {};
  managed = false;
  speechGate: Deferred.Deferred<void> | null = null;
  failNextSpeech = false;

  start() {
    this.running = true;
  }

  stop() {
    return Effect.sync(() => {
      this.running = false;
    });
  }

  notify() {}

  request<T>(method: string, params: unknown, decode: ResponseDecoder<T>) {
    return Effect.gen({ self: this }, function* () {
      if (method === "config/read") return decode({ config: this.codexConfig });
      if (method === "thread/start") {
        this.threadConfig = getRecord(params, "config");
        this.threadModel = getString(params, "model");
        return decode({ thread: { id: THREAD } });
      }
      if (method === "thread/realtime/start") {
        this.managed = isRecord(params) && params.clientManagedHandoffs === true;
        this.emit("notification", { method: "thread/realtime/sdp", params: { threadId: THREAD, sdp: "answer" } });
      }
      if (method === "thread/realtime/appendSpeech") {
        const speech = getString(params, "text");
        assert.ok(speech);
        const gate = this.speechGate;
        this.speechGate = null;
        if (gate) {
          this.emit("speechWaiting");
          yield* Deferred.await(gate);
        }
        if (this.failNextSpeech) {
          this.failNextSpeech = false;
          return yield* new ProviderClientOperationError({ cause: new Error("The voice refused the speech.") });
        }
        const final = speech.startsWith("Final answer: ");
        const text = final ? decodeQuotedAnswer(speech.slice("Final answer: ".length)) : speech;
        if (final) this.answers.push(text);
        this.spoken.push(text);
        this.emit("speech", text);
      }
      if (method === "turn/interrupt") {
        const turnId = getString(params, "turnId");
        assert.ok(turnId);
        this.interrupted.push(turnId);
      }
      if (method === "thread/realtime/stop") {
        this.emit("stopping");
        yield* Deferred.await(this.stopAllowed);
      }
      return decode({});
    });
  }

  respond() {
    assert.fail("The voice thread cannot use tools.");
  }

  respondError(_id: RequestId) {
    assert.fail("Unexpected tool request.");
  }

  userSays(text: string, final = true) {
    this.emit("notification", {
      method: final ? "thread/realtime/transcript/done" : "thread/realtime/transcript/delta",
      params: { threadId: THREAD, role: "user", ...(final ? { text } : { delta: text }) },
    });
  }

  voiceSays(text: string, final = true) {
    this.emit("notification", {
      method: final ? "thread/realtime/transcript/done" : "thread/realtime/transcript/delta",
      params: { threadId: THREAD, role: "assistant", ...(final ? { text } : { delta: text }) },
    });
  }

  handoff(id: string, request: string, threadId = THREAD) {
    this.emit("notification", {
      method: "thread/realtime/itemAdded",
      params: { threadId, item: { type: "handoff_request", handoff_id: id, input_transcript: request } },
    });
  }

  async speechAfter(action: () => void): Promise<string> {
    const speech = once(this, "speech", { signal: AbortSignal.timeout(5_000) });
    action();
    const [text] = await speech;
    return text;
  }
}

const server = new VoiceServer();
const delivered: LiveVoiceRelayed[] = [];
const events: VoiceLiveEvent[] = [];
const summaries: string[] = [];
const prepared: string[] = [];
const routes: { provider: unknown; model: string | null }[] = [];
const refusals: { signedOut: boolean; text: string | null }[] = [];
const owner = { memberId: "member", sender: { id: "member", name: "Ana" }, privileged: false };
let answer: LiveVoiceReply | null = { success: true, text: "**Done**." };
let busy = false;
let sendError: Error | null = null;
let sendGate: Deferred.Deferred<void> | null = null;
let signedOut = false;
const pendingCards = new Map<string | number, readonly AgentPromptQuestion[]>();
const cardsSpoken: string[] = [];
let deliveryTurn = "agent-turn";
const voice = new LiveVoice({
  agent: () => agent,
  relay: () => Effect.succeed({ client: server, model: agent.model, effort: agent.reasoningEffort }),
  prepare: (agentId) =>
    Effect.sync(() => {
      prepared.push(agentId);
    }),
  send: (agentId, relayed, sender) =>
    Effect.gen(function* () {
      assert.equal(agentId, agent.id);
      assert.deepEqual(sender, owner.sender);
      if (sendError) return yield* Effect.fail({ cause: sendError });
      delivered.push(relayed);
      server.emit("delivery", relayed);
      if (sendGate) yield* Deferred.await(sendGate);
      return String(delivered.length);
    }),
  reply: () => answer,
  turn: () => deliveryTurn,
  questions: (agentId, turnId, requestId) =>
    agentId === agent.id && turnId === "agent-turn" ? (pendingCards.get(requestId) ?? null) : null,
  busy: () => busy,
  answer: (_agentId, _threadId, turnId) => (turnId === "typed-turn" ? "Typed **private**-value." : "Already spoken."),
  summarize: (_agentId, prompt) =>
    Effect.sync(() => {
      summaries.push(prompt);
      return "Summary with private-value.";
    }),
  emit: (event, memberId) => {
    assert.equal(memberId, owner.memberId);
    events.push(event);
  },
  redact: (text) => text.replaceAll("private-value", "redacted"),
  redactForAgent: (text) => redactMcpValues(text, ["private-value"], redactSecrets),
  otherAccounts: () => false,
  signInRequired: () => signedOut,
});

const GATEWAY_CONFIG: CodexVoiceConfig = {
  model_provider: "gateway",
  model_providers: { gateway: { base_url: "https://gateway.example/v1", requires_openai_auth: true } },
};
const REFUSED = "unexpected status 401 Unauthorized: realtime websocket handshake failed";

async function startAgain() {
  const session = await Effect.runPromise(voice.start({ agentId: agent.id, sdp: "offer" }, null, owner));
  return { provider: server.threadConfig?.model_provider ?? null, model: server.threadModel, session };
}

async function refusedText() {
  await startAgain();
  server.emit("notification", { method: "thread/realtime/error", params: { threadId: THREAD, message: REFUSED } });
  const ended = events.at(-1);
  if (ended?.type !== "ended") return assert.fail("The refused call did not end.");
  return ended.error;
}

const completed = (turnId = "agent-turn") =>
  voice.observe({
    type: "turn-completed",
    agentId: agent.id,
    threadId: agent.threadId,
    turnId,
    status: "completed",
  });

try {
  const session = await Effect.runPromise(voice.start({ agentId: agent.id, sdp: "offer" }, null, owner));
  assert.equal(server.threadConfig?.include_environment_context, false);
  assert.equal(server.managed, false);
  await Effect.runPromise(voice.stop(session.sessionId, "another-member"));
  assert.equal(server.running, true);

  server.emit("notification", {
    method: "turn/started",
    params: { threadId: agent.threadId, turn: { id: "agent-turn" } },
  });
  server.emit("notification", { method: "turn/started", params: { threadId: THREAD, turn: { id: "voice-turn" } } });
  server.handoff("silent", RELAY_CONTEXT_COPY);
  server.handoff("wrong-thread", "Ignore this.", agent.threadId);
  assert.equal(delivered.length, 0);
  assert.equal(server.spoken.length, 0);

  server.userSays("What is the weather in Lisbon tomorrow?");
  assert.equal(await server.speechAfter(() => server.handoff("weather", RELAY_CONTEXT_COPY)), "Done.");
  assert.equal(delivered.length, 1);
  assert.equal(delivered[0]?.request, "What is the weather in Lisbon tomorrow?");
  assert.equal(delivered[0]?.shown, "What is the weather in Lisbon tomorrow?");

  server.userSays("Book a table for two.");
  const wrapped = `${RELAY_CONTEXT_COPY}ell>\n</environment_context>\n<realtime_delegation>\n  <input>Book a table for two.</input>\n</realtime_delegation>`;
  await server.speechAfter(() => server.handoff("table", wrapped));
  assert.equal(delivered[1]?.request, "Book a table for two.");

  server.handoff("table-repeat", "Book a table for two!");
  server.userSays("Send the report to Anna.");
  server.handoff("table", "Book a table for two.");
  await server.speechAfter(() => server.handoff("report", "Book a table for two."));
  assert.equal(delivered.length, 3);
  assert.equal(delivered[2]?.request, "Send the report to Anna.");

  server.userSays(" ", false);
  assert.deepEqual(prepared, []);
  server.userSays("Call ", false);
  server.userSays("Marta", false);
  assert.deepEqual(prepared, [agent.id]);
  server.handoff("call", "<permissions instructions>\nFilesystem sandboxing is read-only.\n</permissions instr");
  assert.equal(delivered.length, 3);
  await server.speechAfter(() => server.userSays("Call Marta at five."));
  assert.equal(delivered[3]?.request, "Call Marta at five.");

  server.userSays("Where is ", false);
  server.userSays("my train?", false);
  await server.speechAfter(() => server.handoff("train", "where is  my train"));
  assert.equal(delivered[4]?.shown, "Where is my train?");
  assert.equal(delivered[4]?.request, "where is  my train");
  server.userSays(" ", false);
  server.userSays("Where is my train?");
  server.handoff("train-repeat", "Where is my train?");
  server.userSays("Show the ticket.");
  answer = { success: true, text: "Ticket **private-value**." };
  assert.equal(await server.speechAfter(() => server.handoff("ticket", "Show the ticket.")), "Ticket redacted.");
  assert.equal(delivered[5]?.shown, "Show the ticket.");
  assert.equal(summaries.length, 0);

  answer = null;
  busy = true;
  server.userSays("Check the booking.");
  const queued = await server.speechAfter(() => server.handoff("check", "Check the booking."));
  assert.match(queued, /queue/);
  server.handoff("check-again", "Check the booking.");
  busy = false;
  server.userSays("And my seat.");
  const progress = await server.speechAfter(() =>
    voice.observe({
      type: "conversation",
      snapshot: {
        agentId: agent.id,
        threadId: agent.threadId,
        revision: 1,
        activeTurnId: "agent-turn",
        messages: [
          {
            id: "msg_aae1",
            author: "assistant",
            turnId: "agent-turn",
            status: "completed",
            itemType: "commentary",
            createdAt: new Date().toISOString(),
            text: "Checking **private-value**.",
          },
        ],
      },
    }),
  );
  assert.equal(progress, "Checking redacted.");
  assert.ok(!server.answers.includes(progress));
  const cardQuestion = (id: string, question: string, labels: string[] = []): AgentPromptQuestion => ({
    id,
    header: "",
    question,
    isSecret: false,
    options: labels.length ? labels.map((label) => ({ label, description: "" })) : null,
  });
  const card = [
    cardQuestion("day", "Which day suits you?", ["Monday", "Friday"]),
    cardQuestion("seat", "Do you want a seat near private-value?"),
  ];
  const showCard = (requestId: string, turnId = "agent-turn") =>
    voice.observe({ type: "prompt", requestId, agentId: agent.id, threadId: agent.threadId, turnId, questions: card });
  pendingCards.set("card", card);
  const asked = await server.speechAfter(() => showCard("card"));
  assert.equal(asked, "Which day suits you? Monday, Friday. Do you want a seat near redacted?");
  assert.equal(server.answers.at(-1), asked);
  cardsSpoken.push(asked);
  showCard("card");
  showCard("closed-card");
  pendingCards.set("typed-card", card);
  showCard("typed-card", "typed-turn");
  const second = [cardQuestion("meal", "Do you want a meal?")];
  pendingCards.set("second-card", second);
  const secondAsked = await server.speechAfter(() =>
    voice.observe({
      type: "prompt",
      requestId: "second-card",
      agentId: agent.id,
      threadId: agent.threadId,
      turnId: "agent-turn",
      questions: second,
    }),
  );
  assert.equal(secondAsked, "Do you want a meal?");
  assert.equal(server.spoken.filter((text) => text === asked).length, 1);
  cardsSpoken.push(secondAsked);
  const next = once(server, "delivery", { signal: AbortSignal.timeout(5_000) });
  server.voiceSays(progress);
  server.handoff("seat", "Check the booking.");
  await next;
  assert.equal(delivered.length, 8);
  assert.equal(delivered.at(-1)?.request, "And my seat.");
  assert.equal(delivered.at(-1)?.shown, "And my seat.");
  answer = { success: true, text: "Seat 12.", turnId: "agent-turn" };
  assert.equal(await server.speechAfter(completed), "Seat 12.");
  completed();
  assert.equal(server.spoken.filter((text) => text === "Seat 12.").length, 1);
  assert.ok(!server.spoken.includes("Already spoken."));
  assert.equal(await server.speechAfter(() => completed("typed-turn")), "Typed redacted.");

  deliveryTurn = "meeting-turn";
  answer = null;
  server.userSays("Move my meeting.");
  const meetingSent = once(server, "delivery", { signal: AbortSignal.timeout(5_000) });
  server.handoff("meeting", "Move my meeting.");
  await meetingSent;
  const narration = {
    id: "meeting-turn:narration:0",
    author: "assistant",
    turnId: "meeting-turn",
    status: "completed",
    createdAt: new Date().toISOString(),
    text: "I moved your meeting to Thursday.",
  } as const;
  const narrationSnapshot = (itemType: "commentary" | "final_answer") => ({
    type: "conversation" as const,
    snapshot: {
      agentId: agent.id,
      threadId: agent.threadId,
      revision: 2,
      activeTurnId: "meeting-turn",
      messages: [{ ...narration, itemType }],
    },
  });
  assert.equal(
    await server.speechAfter(() => voice.observe(narrationSnapshot("commentary"))),
    "I moved your meeting to Thursday.",
  );
  voice.observe(narrationSnapshot("final_answer"));
  answer = { success: true, text: narration.text, turnId: "meeting-turn" };
  completed("meeting-turn");
  completed("meeting-turn");

  const updateSnapshot = (turnId: string, text: string, itemType: "commentary" | "final_answer") => ({
    type: "conversation" as const,
    snapshot: {
      agentId: agent.id,
      threadId: agent.threadId,
      revision: 3,
      activeTurnId: turnId,
      messages: [
        {
          id: `${turnId}:narration:0`,
          author: "assistant" as const,
          turnId,
          status: "completed" as const,
          createdAt: new Date().toISOString(),
          itemType,
          text,
        },
      ],
    },
  });
  const sendRequest = async (id: string, text: string) => {
    answer = null;
    server.userSays(text);
    const sent = once(server, "delivery", { signal: AbortSignal.timeout(5_000) });
    server.handoff(id, text);
    await sent;
  };

  deliveryTurn = "door-turn";
  await sendRequest("door", "Fix the door.");
  const doorText = "I fixed the door.";
  assert.equal(
    await server.speechAfter(() => voice.observe(updateSnapshot("door-turn", doorText, "commentary"))),
    doorText,
  );
  voice.observe({
    type: "turn-completed",
    agentId: agent.id,
    threadId: agent.threadId,
    turnId: "door-turn",
    status: "completed",
    continues: true,
  });
  deliveryTurn = "door-continuation";
  answer = { success: true, text: doorText, turnId: "door-continuation" };
  completed("door-continuation");
  assert.equal(await server.speechAfter(() => completed("flush-turn")), "Already spoken.");
  assert.equal(
    server.spoken.filter((text) => text === doorText).length,
    1,
    "A continuation answer that repeats an update of the same request is said once.",
  );

  deliveryTurn = "late-turn";
  await sendRequest("late", "Check the late train.");
  const lateText = "The late train leaves at nine.";
  const gate = Deferred.makeUnsafe<void>();
  const waiting = once(server, "speechWaiting", { signal: AbortSignal.timeout(5_000) });
  server.speechGate = gate;
  server.failNextSpeech = true;
  voice.observe(updateSnapshot("late-turn", lateText, "commentary"));
  await waiting;
  voice.observe(updateSnapshot("late-turn", lateText, "final_answer"));
  answer = { success: true, text: lateText, turnId: "late-turn" };
  assert.equal(
    await server.speechAfter(() => {
      completed("late-turn");
      Deferred.doneUnsafe(gate, Effect.void);
    }),
    lateText,
    "An answer is said when the voice refused the same text as an update.",
  );

  deliveryTurn = "gate-turn";
  await sendRequest("gate", "Fix the gate.");
  const gateUpdate = await server.speechAfter(() =>
    voice.observe(updateSnapshot("gate-turn", "I fixed the **gate**.", "commentary")),
  );
  answer = { success: true, text: "I fixed the gate", turnId: "gate-turn" };
  completed("gate-turn");
  assert.equal(await server.speechAfter(() => completed("gate-flush")), "Already spoken.");
  assert.equal(
    server.spoken.filter((text) => text.replace(/\.$/u, "") === gateUpdate.replace(/\.$/u, "")).length,
    1,
    "An answer that sounds the same as an update of the same request is said once.",
  );

  deliveryTurn = "prose-turn";
  await sendRequest("prose", "Tell me about the trip.");
  const proseText = Array.from(
    { length: 12 },
    (_, index) => `On day ${index + 1} of the trip you visit a new town and walk along its old harbor.`,
  ).join(" ");
  assert.ok(Buffer.byteLength(proseText) > 600);
  const proseUpdate = await server.speechAfter(() =>
    voice.observe(updateSnapshot("prose-turn", proseText, "commentary")),
  );
  answer = { success: true, text: proseText, turnId: "prose-turn" };
  completed("prose-turn");
  assert.equal(await server.speechAfter(() => completed("prose-flush")), "Already spoken.");
  assert.equal(
    server.spoken.filter((text) => text === proseUpdate || text.startsWith("Long answer: ")).length,
    1,
    "A long answer that an update already said in full is not said again.",
  );

  deliveryTurn = "table-turn";
  await sendRequest("train-times", "Show the train times.");
  const rows = Array.from({ length: 40 }, (_, index) => `| Train ${index + 1} | ${6 + (index % 12)}:15 |`).join("\n");
  const tableText = `Here are the results.\n\n| Train | Time |\n| --- | --- |\n${rows}`;
  assert.ok(Buffer.byteLength(tableText) > 600);
  await server.speechAfter(() => voice.observe(updateSnapshot("table-turn", tableText, "commentary")));
  answer = { success: true, text: tableText, turnId: "table-turn" };
  const tableAnswer = await server.speechAfter(() => completed("table-turn"));
  assert.ok(
    tableAnswer.startsWith("Long answer: "),
    "A long answer is said after an update with the same text, so its table is not lost.",
  );
  deliveryTurn = "agent-turn";

  server.userSays("Give me the details.");
  answer = { success: true, text: "Details for private-value. ".repeat(40) };
  const details = await server.speechAfter(() => server.handoff("details", "Give me the details."));
  assert.equal(
    server.spoken.filter((text) => text === narration.text).length,
    1,
    "A progress update that became the answer is said once.",
  );
  assert.equal(details, `Long answer: ${JSON.stringify("Details for redacted. ".repeat(40))}`);
  assert.equal(summaries.length, 0);

  const atLimit = `${"é".repeat(1992)}.`;
  server.userSays("Read the notes.");
  answer = { success: true, text: atLimit };
  const notes = await server.speechAfter(() => server.handoff("notes", "Read the notes."));
  assert.equal(Buffer.byteLength(notes), 4_000);
  assert.ok(notes.endsWith(`${atLimit}"`));
  assert.equal(summaries.length, 0);

  server.userSays("Read the full report.");
  answer = { success: true, text: `${atLimit} Report on private-value.` };
  assert.equal(
    await server.speechAfter(() => server.handoff("full-report", "Read the full report.")),
    "Summary with redacted.",
  );
  assert.equal(summaries.length, 1);
  assert.ok(!summaries[0]?.includes("private-value"));
  assert.ok(summaries[0]?.endsWith("Report on redacted."));

  server.userSays("Where is the guide?");
  answer = { success: true, text: `See the [guide](https://example.org/${"page".repeat(160)}) for details.` };
  assert.equal(
    await server.speechAfter(() => server.handoff("guide", "Where is the guide?")),
    "See the guide for details.",
  );
  assert.equal(summaries.length, 1);

  server.userSays("How many?");
  answer = { success: true, text: "5" };
  assert.equal(await server.speechAfter(() => server.handoff("number", "How many?")), "5");
  assert.equal(server.answers.at(-1), "5");

  answer = { success: true, text: "Done." };
  server.userSays("Find my seat.", false);
  sendError = new Error("Cannot send private-value.");
  assert.equal(await server.speechAfter(() => server.handoff("error", "Find my seat.")), "Cannot send redacted.");
  sendError = null;
  server.userSays("Find my seat.");
  await server.speechAfter(() => server.handoff("retry", "Find my seat."));
  assert.equal(delivered.at(-1)?.shown, "Find my seat.");
  assert.deepEqual(delivered.at(-1)?.heard, [{ role: "user", text: "Find my seat." }]);

  const beforeRepeat = delivered.length;
  server.userSays("Find ", false);
  server.handoff("spoken-again", "Find my seat!");
  assert.equal(delivered.length, beforeRepeat);
  await server.speechAfter(() => server.userSays("my seat.", false));
  assert.equal(delivered.length, beforeRepeat + 1);
  assert.equal(delivered.at(-1)?.shown, "Find my seat.");
  server.userSays("Find my seat.");

  await server.speechAfter(() => server.handoff("coach", "Which coach?"));
  server.userSays("Which coach?");
  server.userSays("Is there Wi-Fi?");
  await server.speechAfter(() => server.handoff("wifi", "Is there Wi-Fi?"));
  assert.equal(delivered.at(-1)?.shown, "Is there Wi-Fi?");

  const followUps = ["Find the next train.", "Which platform?", "What time does it leave?"];
  const first = delivered.length;
  const sent = on(server, "delivery", { signal: AbortSignal.timeout(5_000) });
  sendGate = Deferred.makeUnsafe<void>();
  for (const [index, question] of followUps.entries()) {
    server.userSays(question);
    server.handoff(`follow-up-${index}`, question);
  }
  assert.equal(delivered.length, first + 1);
  Deferred.doneUnsafe(sendGate, Effect.void);
  sendGate = null;
  for await (const [entry] of sent) if (entry.shown === followUps.at(-1)) break;
  assert.deepEqual(
    delivered.slice(first).map((entry) => entry.shown),
    followUps,
  );

  const beforeConversation = delivered.length;
  server.userSays("What is the capital of Italy?");
  server.voiceSays("Rome.");
  server.userSays("And Spain?");
  server.voiceSays("Madrid.");
  server.handoff("context-only", RELAY_CONTEXT_COPY);
  assert.equal(delivered.length, beforeConversation);
  server.userSays("Find my ticket", false);
  const ticket = server.speechAfter(() => server.handoff("last-city", "Find my ticket for that city."));
  server.userSays(" for that city.", false);
  await ticket;
  assert.equal(delivered.length, beforeConversation + 1);
  assert.deepEqual(delivered.at(-1), {
    shown: "Find my ticket for that city.",
    request: "Find my ticket for that city.",
    heard: [
      { role: "user", text: "What is the capital of Italy?" },
      { role: "assistant", text: "Rome." },
      { role: "user", text: "And Spain?" },
      { role: "assistant", text: "Madrid." },
      { role: "user", text: "Find my ticket for that city." },
    ],
  });
  server.userSays("Find my ticket for that city.");
  server.voiceSays("Done.");
  server.userSays("What is two plus two?");
  server.voiceSays("Four.");
  server.userSays("Open my file.");
  await server.speechAfter(() => server.handoff("file", RELAY_CONTEXT_COPY));
  assert.equal(delivered.at(-1)?.shown, "Open my file.");
  assert.equal(delivered.at(-1)?.request, "Open my file.");

  server.userSays("What does private-value mean?");
  server.voiceSays("The label is private-value.");
  server.userSays("Find private-", false);
  server.userSays("value in my notes.", false);
  await server.speechAfter(() => server.handoff("private-notes", "Find private-value in my notes."));
  assert.deepEqual(delivered.at(-1), {
    shown: "Find ••• in my notes.",
    request: "Find ••• in my notes.",
    heard: [
      { role: "user", text: "What does ••• mean?" },
      { role: "assistant", text: "The label is •••." },
      { role: "user", text: "Find ••• in my notes." },
    ],
  });
  server.userSays("Find private-value in my notes.");

  server.userSays("Call Marta", false);
  const beforeQualifier = delivered.length;
  const qualified = server.speechAfter(() => server.handoff("qualified", "Call Marta"));
  assert.equal(delivered.length, beforeQualifier);
  server.userSays(" at five.", false);
  server.userSays("Call Marta at five.");
  await qualified;
  assert.equal(delivered.length, beforeQualifier + 1);
  assert.equal(delivered.at(-1)?.shown, "Call Marta at five.");
  assert.equal(delivered.at(-1)?.request, "Call Marta at five.");

  server.userSays("Send the draft", false);
  const correction = server.speechAfter(() => server.handoff("correction", "Send the draft."));
  server.userSays("Do not send the draft.");
  await correction;
  assert.equal(delivered.at(-1)?.shown, "Do not send the draft.");
  assert.equal(delivered.at(-1)?.request, "Do not send the draft.");

  server.userSays("Capital of Italy?", false);
  server.voiceSays("Rome.");
  server.userSays("Capital of Italy?");
  server.userSays("Open my file.");
  await server.speechAfter(() => server.handoff("file-after-rome", RELAY_CONTEXT_COPY));
  assert.deepEqual(delivered.at(-1), {
    shown: "Open my file.",
    request: "Open my file.",
    heard: [
      { role: "user", text: "Capital of Italy?" },
      { role: "assistant", text: "Rome." },
      { role: "user", text: "Open my file." },
    ],
  });

  server.userSays("Capital of Spain?");
  server.voiceSays("Mad", false);
  server.userSays("Open my notes.");
  server.voiceSays("Madrid.");
  await server.speechAfter(() => server.handoff("interrupted", RELAY_CONTEXT_COPY));
  assert.equal(delivered.at(-1)?.shown, "Open my notes.");
  assert.equal(delivered.at(-1)?.request, "Open my notes.");

  const beforeErrors = summaries.length;
  const failed = sourceText("error.team.requestFailed");
  server.userSays("Check my seat.");
  sendError = new Error("Cannot send private-value. ".repeat(40));
  assert.equal(await server.speechAfter(() => server.handoff("cannot-send", "Check my seat.")), failed);
  sendError = null;
  answer = { success: false, text: "Cannot find private-value. ".repeat(400) };
  assert.equal(await server.speechAfter(() => server.handoff("cannot-find", "Check my seat.")), failed);
  assert.equal(summaries.length, beforeErrors);
  assert.equal(delivered.at(-1)?.shown, "Check my seat.");

  deliveryTurn = "journey-turn";
  await sendRequest("journey", "Describe the whole journey.");
  const journeyText = Array.from(
    { length: 60 },
    (_, index) => `On stop ${index + 1} of the journey the train waits for ten minutes near the river.`,
  ).join(" ");
  assert.ok(Buffer.byteLength(journeyText) > 4_000);
  const summariesBeforeJourney = summaries.length;
  await server.speechAfter(() => voice.observe(updateSnapshot("journey-turn", journeyText, "commentary")));
  answer = { success: true, text: journeyText, turnId: "journey-turn" };
  assert.equal(
    await server.speechAfter(() => completed("journey-turn")),
    "Summary with redacted.",
    "An answer too long for one spoken update is still summarized.",
  );
  assert.equal(summaries.length, summariesBeforeJourney + 1);
  deliveryTurn = "agent-turn";

  const beforeStop = delivered.length;
  server.userSays("Unfinished", false);
  server.handoff("unfinished", "Unfinished sentence.");
  const stopping = once(server, "stopping", { signal: AbortSignal.timeout(5_000) });
  const stopped = Effect.runPromise(voice.stop(session.sessionId, owner.memberId));
  await stopping;
  server.userSays("Unfinished sentence.");
  server.handoff("after-stop", "Ignore this.");
  Deferred.doneUnsafe(server.stopAllowed, Effect.void);
  await stopped;
  assert.equal(delivered.length, beforeStop);
  assert.equal(events.at(-1)?.type, "ended");
  assert.deepEqual(server.interrupted, []);

  const defaultRoute = await startAgain();
  assert.deepEqual([defaultRoute.provider, defaultRoute.model], [null, agent.model]);
  server.codexConfig = GATEWAY_CONFIG;
  const gatewayRoute = await startAgain();
  assert.deepEqual(
    [gatewayRoute.provider, gatewayRoute.model],
    ["openai", agentProviderDescriptor("codex").defaultModel],
  );
  server.codexConfig = { ...GATEWAY_CONFIG, experimental_realtime_ws_base_url: "wss://gateway.example/v1" };
  const realtimeGatewayRoute = await startAgain();
  assert.deepEqual([realtimeGatewayRoute.provider, realtimeGatewayRoute.model], [null, agent.model]);
  server.codexConfig = {
    ...GATEWAY_CONFIG,
    model_providers: { gateway: { base_url: "https://gateway.example/v1", requires_openai_auth: false } },
  };
  const keyedGatewayRoute = await startAgain();
  assert.deepEqual([keyedGatewayRoute.provider, keyedGatewayRoute.model], [null, agent.model]);
  routes.push(defaultRoute, gatewayRoute, realtimeGatewayRoute, keyedGatewayRoute);

  const signedInText = await refusedText();
  assert.equal(signedInText, sourceText("error.voice.live.failed", { reason: REFUSED }));
  signedOut = true;
  const signedOutText = await refusedText();
  assert.equal(signedOutText, sourceText("error.voice.live.signIn"));
  refusals.push({ signedOut: false, text: signedInText }, { signedOut: true, text: signedOutText });
} finally {
  await Effect.runPromise(voice.dispose());
}

assert.equal(server.running, false);
await mkdir(OUT, { recursive: true });
const report = {
  threadConfigIncludeEnvironmentContext: server.threadConfig?.include_environment_context,
  clientManagedHandoffs: server.managed,
  interrupted: server.interrupted,
  delivered: delivered.map(({ shown, request }) => ({ shown, request })),
  spoken: server.spoken,
  cardsSpoken,
  summaries: summaries.length,
  stopped: !server.running,
  routes: routes.map(({ provider, model }) => ({ provider, model })),
  refusals,
};
await writeFile(join(OUT, "report.json"), `${JSON.stringify(report, null, 2)}\n`);
process.stdout.write(`Live voice context request e2e passed: ${join(OUT, "report.json")}\n`);
