import assert from "node:assert/strict";
import { EventEmitter, on, once } from "node:events";
import { mkdir, writeFile } from "node:fs/promises";
import { join, resolve } from "node:path";
import { setImmediate } from "node:timers/promises";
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
  speechGate: Deferred.Deferred<"say" | "refuse"> | null = null;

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
        if (gate) {
          this.speechGate = null;
          this.emit("speechWaiting");
          if ((yield* Deferred.await(gate)) === "refuse")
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
const updateCases: Record<string, string[]> = {};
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
  answer: (_agentId, _threadId, turnId) => {
    if (turnId === "typed-turn") return "Typed **private**-value.";
    return answer?.turnId === turnId ? answer.text : "Already spoken.";
  },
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

async function request(turnId: string, text: string) {
  deliveryTurn = turnId;
  answer = null;
  server.userSays(text);
  const sent = once(server, "delivery", { signal: AbortSignal.timeout(5_000) });
  server.handoff(`${turnId}-request`, text);
  await sent;
  await setImmediate();
}

const update = (turnId: string, text: string, index = 0) =>
  voice.observe({
    type: "conversation",
    snapshot: {
      agentId: agent.id,
      threadId: agent.threadId,
      revision: 2,
      activeTurnId: turnId,
      messages: [
        {
          id: `${turnId}:narration:${index}`,
          author: "assistant",
          turnId,
          status: "completed",
          itemType: "commentary",
          createdAt: new Date().toISOString(),
          text,
        },
      ],
    },
  });

async function holdSpeech(action: () => void) {
  const gate = Deferred.makeUnsafe<"say" | "refuse">();
  server.speechGate = gate;
  const waiting = once(server, "speechWaiting", { signal: AbortSignal.timeout(5_000) });
  action();
  await waiting;
  return (result: "say" | "refuse") => Deferred.doneUnsafe(gate, Effect.succeed(result));
}

async function spokenAfter(name: string, from: number, settle: () => void) {
  const speeches = on(server, "speech", { signal: AbortSignal.timeout(5_000) });
  settle();
  for await (const [text] of speeches) if (text === "Already spoken.") break;
  const spoken = server.spoken.slice(from, -1);
  updateCases[name] = spoken.map((text) => (text.length > 120 ? `${text.slice(0, 120)}…` : text));
  return spoken;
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

  server.userSays("Give me the details.");
  answer = { success: true, text: "Details for private-value. ".repeat(40) };
  const details = await server.speechAfter(() => server.handoff("details", "Give me the details."));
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

  const failedDeliveries = delivered.length;
  const failuresSpoken = server.answers.length;
  for (const id of ["cannot-find-again", "cannot-find-third", "cannot-find-fourth"])
    server.handoff(id, "Check my seat.");
  const failureAfterRetry = await server.speechAfter(() => {
    server.userSays("Check my seat.");
    server.handoff("cannot-find-spoken", "Check my seat.");
  });
  assert.equal(failureAfterRetry, failed);
  assert.equal(delivered.length, failedDeliveries + 1);
  assert.equal(server.answers.length, failuresSpoken + 1);
  assert.equal(delivered.at(-1)?.shown, "Check my seat.");

  let handoffs = 0;
  const forgetHeldRetry = async () => {
    server.handoff(`forget-${handoffs++}`, RELAY_CONTEXT_COPY);
    await setImmediate();
  };
  const deliveriesOf = async (action: () => void) => {
    const before = delivered.length;
    action();
    for (let turn = 0; turn < 5; turn++) await setImmediate();
    return delivered.slice(before).map(({ request }) => request);
  };
  const handoff = (text: string) => server.handoff(`order-${handoffs++}`, text);
  const failedRequest = async (text: string, before: () => void) => {
    await forgetHeldRetry();
    before();
    answer = { success: false, text: "The gate is closed." };
    assert.equal(await server.speechAfter(() => handoff(text)), "The gate is closed.");
  };
  const retryOrders: { name: string; request: string; before: () => void }[] = [
    { name: "one line", request: "Check gate one.", before: () => server.userSays("Check gate one.") },
    {
      name: "a voice line before the handoff",
      request: "Check gate two.",
      before: () => {
        server.userSays("Check gate two.");
        server.voiceSays("Okay.");
      },
    },
    {
      name: "two lines and a voice line",
      request: "Check gate three please.",
      before: () => {
        server.userSays("Check gate three.");
        server.userSays("Please.");
        server.voiceSays("Okay.");
      },
    },
    {
      name: "other words and a voice line",
      request: "Check gate four.",
      before: () => {
        server.userSays("Can you check gate four please?");
        server.voiceSays("Okay.");
      },
    },
  ];
  for (const { name, request, before } of retryOrders) {
    await failedRequest(request, before);
    const repeats = await deliveriesOf(() => {
      for (let repeat = 0; repeat < 3; repeat++) handoff(request);
    });
    assert.deepEqual(repeats, [], `No repeat: ${name}`);
    await forgetHeldRetry();
    for (const round of [1, 2]) {
      const spoken = await deliveriesOf(() => {
        server.userSays(request);
        server.voiceSays("Trying again.");
        handoff(request);
      });
      assert.deepEqual(spoken, [request], `Spoken retry ${round}: ${name}`);
      const lateTranscript = await deliveriesOf(() => {
        handoff(request);
        server.userSays(request, false);
        server.userSays(request);
      });
      assert.deepEqual(lateTranscript, [request], `Retry ${round} with a late transcript: ${name}`);
      assert.deepEqual(await deliveriesOf(() => handoff(request)), [], `No repeat after retry ${round}: ${name}`);
      await forgetHeldRetry();
    }
  }

  const failure = "The gate is closed.";
  await failedRequest("Check gate five.", () => server.voiceSays("Okay."));
  const lateFirstTranscript = await deliveriesOf(() => {
    handoff("Check gate five.");
    server.userSays("Check gate five.");
    server.voiceSays(failure);
    handoff("Check gate five.");
  });
  assert.deepEqual(lateFirstTranscript, [], "The late transcript of the failed request is not a retry.");
  await forgetHeldRetry();
  assert.deepEqual(
    await deliveriesOf(() => {
      server.userSays("Check gate five.");
      handoff("Check gate five.");
    }),
    ["Check gate five."],
  );

  const newRequest = await deliveriesOf(() => {
    handoff("Check gate five.");
    server.userSays("Book a ", false);
    handoff("Book a taxi.");
    server.userSays("Book a taxi.");
  });
  assert.deepEqual(newRequest, ["Book a taxi."], "A new request replaces a repeat that waits for speech.");

  const ownWords = [
    { request: "Check gate ten.", lines: ["Can you check gate ten please?"] },
    { request: "Check gate eleven please.", lines: ["Check gate eleven.", "Please."] },
  ];
  for (const { request, lines } of ownWords) {
    const speak = () => {
      for (const line of lines) server.userSays(line);
    };
    await failedRequest(request, () => {
      speak();
      server.voiceSays("Okay.");
    });
    for (const round of [1, 2]) {
      const ownRetry = await deliveriesOf(() => {
        handoff(request);
        speak();
      });
      assert.equal(ownRetry.length, 1, `Late retry ${round} in the user's own words: ${request}`);
      const exactRetry = await deliveriesOf(() => {
        server.userSays(request);
        handoff(request);
      });
      assert.equal(exactRetry.length, 1, `Retry ${round} in the words of the handoff: ${request}`);
    }
  }

  const nextRequest = async (action: () => void) => {
    const sent = once(server, "delivery", { signal: AbortSignal.timeout(5_000) });
    const before = delivered.length;
    action();
    await sent;
    for (let turn = 0; turn < 5; turn++) await setImmediate();
    return delivered.slice(before).map(({ request, shown }) => ({ request, shown }));
  };
  const otherWords: { lines: string[]; voiceLine: string | null }[] = [
    { lines: ["Try again."], voiceLine: null },
    { lines: ["Yes, please try again."], voiceLine: "Trying again." },
    { lines: ["Can you check gate nine again?"], voiceLine: null },
    { lines: ["Please.", "Try gate nine again."], voiceLine: null },
    { lines: ["Never mind."], voiceLine: "Okay." },
  ];
  for (const { lines, voiceLine } of otherWords) {
    const spoken = lines.join("\n");
    await failedRequest("Check gate nine.", () => server.userSays("Check gate nine."));
    const late = await nextRequest(() => {
      handoff("Check gate nine.");
      for (const line of lines) {
        server.userSays(line, false);
        server.userSays(line);
      }
      if (voiceLine) server.voiceSays(voiceLine);
    });
    assert.deepEqual(late, [{ request: spoken, shown: spoken }], `Late speech in other words is sent: ${spoken}`);
    const repeats = await deliveriesOf(() => {
      for (let repeat = 0; repeat < 3; repeat++) handoff("Check gate nine.");
    });
    assert.deepEqual(repeats, [], `No repeat after late speech in other words: ${spoken}`);

    await failedRequest("Check gate nine.", () => server.userSays("Check gate nine."));
    const inOrder = await nextRequest(() => {
      for (const line of lines) server.userSays(line);
      if (voiceLine) server.voiceSays(voiceLine);
      handoff("Check gate nine.");
    });
    assert.deepEqual(inOrder, [{ request: spoken, shown: spoken }], `Speech before the handoff is sent: ${spoken}`);
    const saidAgain = await nextRequest(() => {
      handoff("Check gate nine.");
      for (const line of lines) server.userSays(line);
    });
    assert.deepEqual(saidAgain, [{ request: spoken, shown: spoken }], `The same other words again: ${spoken}`);
  }

  await failedRequest("Check gate nine.", () => server.userSays("Check gate nine."));
  const retryBeforeThanks = await deliveriesOf(() => {
    server.userSays("Check gate nine.");
    server.voiceSays("Okay.");
    server.userSays("Thanks.");
    server.voiceSays("You are welcome.");
    handoff("Check gate nine.");
  });
  assert.deepEqual(retryBeforeThanks, ["Check gate nine."], "Small talk does not replace a spoken retry.");
  await forgetHeldRetry();

  for (const announcement of ["Okay.", null]) {
    await failedRequest("Check gate nine.", () => server.userSays("Check gate nine."));
    await nextRequest(() => {
      server.once("delivery", () => {
        answer = null;
      });
      handoff("Check gate nine.");
      server.userSays("Never mind.");
    });
    const askedAnew = await deliveriesOf(() => {
      server.userSays("Check gate nine.");
      if (announcement) server.voiceSays(announcement);
      handoff("Check gate nine.");
      handoff("Check gate nine.");
    });
    assert.deepEqual(askedAnew, ["Check gate nine."], `The old request spoken anew is sent once: ${announcement}`);
  }

  await failedRequest("Check gate nine.", () => server.userSays("Check gate nine."));
  const chain = await deliveriesOf(() => {
    for (const line of ["Try again.", "Never mind."]) {
      server.userSays(line);
      server.voiceSays("Okay.");
      handoff("Check gate nine.");
      handoff("Check gate nine.");
    }
  });
  assert.deepEqual(chain, ["Try again.", "Never mind."], "A chain of failures never runs the old request.");

  for (const voiceLine of ["Okay.", null]) {
    await failedRequest("Check gate nine.", () => server.userSays("Check gate nine."));
    const whileRunning = await deliveriesOf(() => {
      server.once("delivery", () => {
        answer = null;
      });
      for (const line of ["Try again.", "Never mind."]) {
        server.userSays(line);
        if (voiceLine) server.voiceSays(voiceLine);
        handoff("Check gate nine.");
        handoff("Check gate nine.");
      }
    });
    assert.deepEqual(whileRunning, ["Try again.", "Never mind."], `Other words while a retry runs: ${voiceLine}`);
  }

  const beforeCab = delivered.length;
  await failedRequest("Check gate nine.", () => server.userSays("Check gate nine."));
  handoff("Check gate nine.");
  server.userSays("Can you get me a cab?", false);
  server.userSays("Can you get me a cab?");
  handoff("Get me a cab.");
  await failedRequest("Check gate twelve.", () => server.userSays("Check gate twelve."));
  await nextRequest(() => {
    handoff("Check gate twelve.");
    server.userSays("One more time.");
  });
  assert.deepEqual(
    delivered.slice(beforeCab).map(({ request }) => request),
    ["Check gate nine.", "Get me a cab.", "Check gate twelve.", "One more time."],
    "The handoff of a new request replaces the late speech.",
  );

  await failedRequest("Check gate nine.", () => server.userSays("Check gate nine."));
  const requestsOf = async (action: () => void) => (await nextRequest(action)).map(({ request }) => request);
  const now = performance.now.bind(performance);
  const cab = await requestsOf(() => {
    handoff("Check gate nine.");
    server.userSays("Can you get me a cab?");
  });
  assert.deepEqual(cab, ["Can you get me a cab?"]);
  assert.deepEqual(
    await deliveriesOf(() => {
      server.voiceSays("Let me see.");
      handoff("Get me a cab.");
      handoff("Get me a cab now.");
    }),
    [],
    "A late handoff of speech that was sent already is not sent.",
  );
  performance.now = () => now() + 60_000;
  assert.deepEqual(
    await deliveriesOf(() => {
      handoff("Get me a cab.");
      handoff("Get me a cab now.");
    }),
    [],
    "The same handoff is not sent after the request failed later.",
  );
  performance.now = now;
  await failedRequest("Check gate nine.", () => server.userSays("Check gate nine."));
  await requestsOf(() => {
    handoff("Check gate nine.");
    server.userSays("Can you get me a cab?");
  });
  assert.deepEqual(
    await requestsOf(() => {
      answer = null;
      handoff("Book a boat.");
      handoff("Book a boat.");
      server.userSays("Could you book a boat?");
    }),
    ["Could you book a boat?"],
    "A new request with a late transcript is still sent.",
  );
  const sameWordsAndVoice = await requestsOf(() => {
    for (const text of ["Book a plane.", "Book a plane now.", "Book a plane."]) handoff(text);
    server.userSays("Book a plane.");
    server.voiceSays("Okay.");
  });
  assert.deepEqual(sameWordsAndVoice, ["Book a plane."], "The words of a waiting new request do not block it.");
  performance.now = () => now() + 60_000;
  assert.deepEqual(
    await deliveriesOf(() => {
      for (const text of ["Book a plane now.", "Book a plane."]) handoff(text);
    }),
    [],
    "The other words of the handoff are still known after the send.",
  );
  performance.now = now;
  answer = { success: false, text: "The gate is closed." };
  performance.now = () => now() + 60_000;
  assert.deepEqual(
    await deliveriesOf(() => handoff("Close the gate.")),
    ["Close the gate."],
    "A later handoff with no transcript is sent at once.",
  );
  performance.now = now;
  assert.deepEqual(
    await deliveriesOf(() => {
      server.userSays("Please open the gate.");
      handoff("Open the gate.");
    }),
    ["Open the gate."],
    "A new request with its transcript is sent as before.",
  );

  await failedRequest("Check gate nine.", () => server.userSays("Check gate nine."));
  handoff("Check gate nine.");
  performance.now = () => now() + 60_000;
  assert.deepEqual(
    (await nextRequest(() => server.userSays("Check gate nine."))).map(({ request }) => request),
    ["Check gate nine."],
    "The same words are sent at any time.",
  );
  handoff("Check gate nine.");
  performance.now = () => now() + 120_000;
  const beforeLateTalk = delivered.length;
  server.userSays("The weather is nice.");
  performance.now = now;
  await failedRequest("Check gate twelve.", () => server.userSays("Check gate twelve."));
  await nextRequest(() => {
    handoff("Check gate twelve.");
    server.userSays("One more time.");
  });
  assert.ok(
    delivered.slice(beforeLateTalk).every(({ request }) => !request.includes("Check gate nine.")),
    "Other speech long after a repeat does not send it.",
  );

  await failedRequest("Check gate eight.", () => server.userSays("Check gate eight."));
  const queuedRequests = await deliveriesOf(() => {
    const gate = Deferred.makeUnsafe<void>();
    sendGate = gate;
    server.userSays("Check gate eight.");
    handoff("Check gate eight.");
    handoff("Check gate eight.");
    server.userSays("Book a train.");
    handoff("Book a train.");
    sendGate = null;
    Deferred.doneUnsafe(gate, Effect.void);
  });
  assert.deepEqual(
    queuedRequests,
    ["Check gate eight.", "Book a train."],
    "A queued repeat does not run after a newer request.",
  );

  await failedRequest("Check gate six.", () => server.voiceSays("Okay."));
  assert.deepEqual(
    await deliveriesOf(() => {
      server.voiceSays(failure);
      server.userSays("Check gate six.");
      handoff("Check gate six.");
    }),
    ["Check gate six."],
    "Speech after the spoken failure is a retry when the first transcript never came.",
  );

  await forgetHeldRetry();
  server.userSays("Check gate seven.");
  server.voiceSays("What?");
  answer = { success: true, text: "Gate seven is open." };
  await server.speechAfter(() => handoff("Check gate seven."));
  assert.deepEqual(
    await deliveriesOf(() => {
      server.userSays("Check gate seven.");
      handoff("Check gate seven.");
    }),
    [],
    "A late transcript after a success does not send the request again.",
  );
  await forgetHeldRetry();

  const finish = (turnId: string, text: string) => {
    answer = { success: true, text, turnId };
    completed(turnId);
    completed(`${turnId}-end`);
  };

  let from = server.spoken.length;
  await request("same", "Move my meeting.");
  await server.speechAfter(() => update("same", "I moved your **meeting** to Thursday."));
  assert.deepEqual(
    await spokenAfter("same text", from, () => finish("same", "I moved your meeting to Thursday")),
    ["I moved your meeting to Thursday."],
    "An update that becomes the answer is said once.",
  );

  from = server.spoken.length;
  await request("other", "Move my lunch.");
  await server.speechAfter(() => update("other", "I am moving your lunch."));
  assert.deepEqual(await spokenAfter("other text", from, () => finish("other", "Your lunch is at two.")), [
    "I am moving your lunch.",
    "Your lunch is at two.",
  ]);

  from = server.spoken.length;
  await request("again", "Move my lunch again.");
  assert.deepEqual(
    await spokenAfter("same text as an earlier request", from, () => finish("again", "I am moving your lunch.")),
    ["I am moving your lunch."],
    "Only the updates of the same request count.",
  );

  from = server.spoken.length;
  await request("in-flight", "Check the train.");
  const sayTrain = await holdSpeech(() => update("in-flight", "The train leaves at nine."));
  assert.deepEqual(
    await spokenAfter("update in flight", from, () => {
      finish("in-flight", "The train leaves at nine.");
      sayTrain("say");
    }),
    ["The train leaves at nine."],
  );

  from = server.spoken.length;
  await request("refused", "Check the bus.");
  const refuseBus = await holdSpeech(() => update("refused", "The bus leaves at ten."));
  assert.deepEqual(
    await spokenAfter("refused update", from, () => {
      finish("refused", "The bus leaves at ten.");
      refuseBus("refuse");
    }),
    ["The bus leaves at ten."],
    "The answer is said when the voice refused the update.",
  );
  assert.equal(server.answers.at(-2), "The bus leaves at ten.");

  from = server.spoken.length;
  await request("queued", "Check the ferry.");
  const sayFerry = await holdSpeech(() => update("queued", "I am checking the ferry."));
  update("queued", "The ferry leaves at noon.", 1);
  assert.deepEqual(
    await spokenAfter("queued update", from, () => {
      finish("queued", "The ferry leaves at noon.");
      sayFerry("say");
    }),
    ["I am checking the ferry.", "The ferry leaves at noon."],
  );
  assert.equal(server.answers.at(-2), "The ferry leaves at noon.");

  const prose = "You visit a new town and walk along its old harbor. ".repeat(20).trim();
  from = server.spoken.length;
  await request("prose", "Tell me about the trip.");
  await server.speechAfter(() => update("prose", prose));
  assert.deepEqual(await spokenAfter("long text", from, () => finish("prose", prose)), [prose]);

  const table = `Here are the times.\n\n| Train | Time |\n| --- | --- |\n${"| Nine | 9:15 |\n".repeat(50)}`;
  from = server.spoken.length;
  await request("table", "Show the train times.");
  await server.speechAfter(() => update("table", table));
  const tableSpoken = await spokenAfter("long text with a table", from, () => finish("table", table));
  assert.equal(tableSpoken.length, 2);
  assert.ok(tableSpoken[1]?.startsWith("Long answer: "), "The voice still tells the user about the table.");

  const journey = "The train waits for ten minutes near the river. ".repeat(100).trim();
  from = server.spoken.length;
  await request("journey", "Describe the whole journey.");
  await server.speechAfter(() => update("journey", journey));
  assert.deepEqual(await spokenAfter("text over the speech limit", from, () => finish("journey", journey)), [
    journey,
    "Summary with redacted.",
  ]);

  from = server.spoken.length;
  await request("checked", "Fix the door.");
  answer = { success: true, text: "I fixed the door.", turnId: "checked" };
  await server.speechAfter(() =>
    voice.observe({
      type: "turn-completed",
      agentId: agent.id,
      threadId: agent.threadId,
      turnId: "checked",
      status: "completed",
      continues: true,
    }),
  );
  deliveryTurn = "checked-again";
  const confirmed = "I checked again and my last answer stays correct.";
  assert.deepEqual(
    await spokenAfter("continuation that confirms the answer", from, () => finish("checked-again", confirmed)),
    ["I fixed the door.", confirmed],
    "A continuation does not hide the first answer.",
  );

  from = server.spoken.length;
  await request("failed", "Check the plane.");
  await server.speechAfter(() => update("failed", "I cannot find the plane."));
  assert.deepEqual(
    await spokenAfter("failed request", from, () => {
      answer = { success: false, text: "I cannot find the plane.", turnId: "failed" };
      completed("failed");
      completed("failed-end");
    }),
    ["I cannot find the plane.", "I cannot find the plane."],
    "A failure is always said.",
  );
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
  updateCases,
  summaries: summaries.length,
  stopped: !server.running,
  routes: routes.map(({ provider, model }) => ({ provider, model })),
  refusals,
};
await writeFile(join(OUT, "report.json"), `${JSON.stringify(report, null, 2)}\n`);
process.stdout.write(`Live voice context request e2e passed: ${join(OUT, "report.json")}\n`);
