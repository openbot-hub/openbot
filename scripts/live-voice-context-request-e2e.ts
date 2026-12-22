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
let mayChat = true;
const owner = { memberId: "member", sender: { id: "member", name: "Ana" }, privileged: false, mayChat: () => mayChat };
let answer: LiveVoiceReply | null = { success: true, text: "**Done**." };
let busy = false;
let sendError: Error | null = null;
let sendGate: Deferred.Deferred<void> | null = null;
let signedOut = false;
const callEnds: { name: string; messages: { shown: string; request: string }[] }[] = [];
const pendingCards = new Map<string | number, readonly AgentPromptQuestion[]>();
const cardsSpoken: string[] = [];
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
  turn: () => "agent-turn",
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
  assert.deepEqual(
    delivered.slice(beforeStop).map(({ shown, request }) => ({ shown, request })),
    [{ shown: "Unfinished", request: "Unfinished sentence." }],
  );
  assert.equal(events.at(-1)?.type, "ended");
  assert.deepEqual(server.interrupted, []);

  answer = null;
  const settled = () => Effect.runPromise(Effect.sleep("50 millis"));
  const call = async (name: string, run: (stop: () => Promise<void>) => Promise<void> | void) => {
    const from = delivered.length;
    const { session: started } = await startAgain();
    await run(() => Effect.runPromise(voice.stop(started.sessionId, owner.memberId)));
    await settled();
    const messages = delivered.slice(from).map(({ shown, request }) => ({ shown, request }));
    callEnds.push({ name, messages });
    return messages;
  };
  const same = (...texts: string[]) => texts.map((text) => ({ shown: text, request: text }));
  const opening = async () => {
    server.userSays("Write a report", false);
    const sent = once(server, "delivery", { signal: AbortSignal.timeout(5_000) });
    server.handoff("opening", "Write a report");
    await sent;
  };

  assert.deepEqual(
    await call("the user ends the call while the last words are transcribed", async (stop) => {
      await opening();
      server.userSays(". It must name private-value", false);
      const stopping = stop();
      server.userSays(" and Anna", false);
      server.userSays("Write a report. It must name private-value and Anna.");
      await stopping;
    }),
    same("Write a report", "It must name ••• and Anna."),
  );
  assert.deepEqual(
    await call("the words after a sent request stay in the next request", async (stop) => {
      await opening();
      server.userSays(" . Also, book the small room", false);
      server.userSays(" and order lunch", false);
      const sent = once(server, "delivery", { signal: AbortSignal.timeout(5_000) });
      server.handoff("lunch", "and order lunch");
      await sent;
      server.userSays("Write a report . Also, book the small room and order lunch.");
      await stop();
    }),
    same("Write a report", "Also, book the small room and order lunch"),
  );
  assert.deepEqual(
    await call("a request that is already in the chat is not sent again", async (stop) => {
      await opening();
      server.userSays("Write a report.");
      server.voiceSays("Got it.");
      await stop();
    }),
    same("Write a report"),
  );
  assert.deepEqual(
    await call("a transcript that comes after its request is not sent again", async (stop) => {
      const sent = once(server, "delivery", { signal: AbortSignal.timeout(5_000) });
      server.handoff("early", "Which coach?");
      await sent;
      server.userSays("Which coach?");
      server.userSays("And which seat?");
      await stop();
    }),
    same("Which coach?", "And which seat?"),
  );
  assert.deepEqual(
    await call("small talk that the voice answers stays out of the chat", async (stop) => {
      server.userSays("What is two plus two?");
      server.voiceSays("Four.");
      server.userSays("And three plus three?");
      server.voiceSays("Si", false);
      await stop();
    }),
    [],
  );
  assert.deepEqual(
    await call(
      "a late part of an earlier voice reply does not answer the words that the user still says",
      async (stop) => {
        await opening();
        server.userSays("Write a report");
        server.voiceSays("Got it, I'll review the orders", false);
        server.userSays("It", false);
        server.voiceSays("Got it, I'll review the orders");
        server.voiceSays(" and", false);
        server.userSays(" must name", false);
        server.voiceSays("and");
        server.voiceSays(" then", false);
        server.userSays(" Anna", false);
        await Promise.all([stop(), server.userSays("It must name Anna")]);
      },
    ),
    same("Write a report", "It must name Anna"),
  );
  assert.deepEqual(
    await call("the connection to OpenAI drops", async () => {
      server.userSays("Call Marta at five", false);
      server.emit("notification", {
        method: "thread/realtime/closed",
        params: { threadId: THREAD, reason: "transport_closed" },
      });
    }),
    same("Call Marta at five"),
  );
  assert.deepEqual(
    await call("the member loses access while the last words are transcribed", async (stop) => {
      server.userSays("Call Marta", false);
      const stopping = stop();
      mayChat = false;
      server.userSays("Call Marta");
      await stopping;
    }),
    [],
  );
  mayChat = true;
  assert.deepEqual(
    await call("a request before its transcript goes to the agent complete and one time", async (stop) => {
      await opening();
      server.userSays(" . Also, book the small", false);
      const sent = once(server, "delivery", { signal: AbortSignal.timeout(5_000) });
      server.handoff("room", "Also, book the small room");
      await sent;
      server.userSays(" room", false);
      server.userSays("Write a report . Also, book the small room");
      await stop();
    }),
    [...same("Write a report"), { shown: "Also, book the small", request: "Also, book the small room" }],
  );
  assert.deepEqual(
    await call("a request in a language without spaces is not sent again in part", async (stop) => {
      server.userSays("帮我写报告", false);
      const sent = once(server, "delivery", { signal: AbortSignal.timeout(5_000) });
      server.handoff("chinese", "帮我写报告给安娜");
      await sent;
      server.userSays("给安娜", false);
      server.userSays("帮我写报告给安娜");
      await stop();
    }),
    [{ shown: "帮我写报告", request: "帮我写报告给安娜" }],
  );
  sendError = new Error("The queue is closed.");
  assert.deepEqual(
    await call("a failed send does not stop the end of the call", async (stop) => {
      server.userSays("Call Marta.");
      await stop();
    }),
    [],
  );
  sendError = null;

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
  await startAgain();
  server.userSays("Call Marta when the app closes", false);
} finally {
  const beforeDispose = delivered.length;
  await Effect.runPromise(voice.dispose());
  assert.equal(delivered.length, beforeDispose);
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
  callEnds,
  stopped: !server.running,
  routes: routes.map(({ provider, model }) => ({ provider, model })),
  refusals,
};
await writeFile(join(OUT, "report.json"), `${JSON.stringify(report, null, 2)}\n`);
process.stdout.write(`Live voice context request e2e passed: ${join(OUT, "report.json")}\n`);
