import assert from "node:assert/strict";
import { mkdirSync } from "node:fs";
import { resolve } from "node:path";
import {
  DEFAULT_GLIDE_PREFERENCES,
  GLIDE_USAGE_ID,
  type GlidePreferences,
  type OpenBotDesktopApi,
  type QueueDelivery,
  type ScreenAskReplies,
  type ScreenAskSession,
  type ScreenAssistantView,
} from "@openbot/contracts/ipc";
import { screenSessionImage } from "../src/main/screen-session-image";
import { argument, connectChannelE2e, writeReport } from "./channel-e2e-support";
import {
  glideOpenPanel,
  glidePanels,
  glideTextField,
  glideWaitForInputBubble,
  openTestFrame,
  openTestGlide,
  removeTestFrame,
  speechFile,
} from "./glide-panel-e2e-support";

const service = argument("service") ?? "app";
assert.ok(service === "app" || service === "test-client");
const quick = process.argv.includes("--quick");
const name = `screen-${quick ? "quick" : "session"}-${service}`;
const out = resolve(".openbot-build", name);
mkdirSync(out, { recursive: true });

function spoken(text: string, rate: number) {
  return speechFile(text, { voice: "Samantha", rate }).toString("base64");
}

interface TestSession {
  results: {
    captures: number;
    confirmations: number;
    privateRequests: number;
    watching: boolean;
    messages: string[];
    images: number[][];
    transcripts: string[];
    recordings: number;
    streams: number;
    continuousCommands: number;
    dictationSamples: number[];
    predictions: (number | null)[];
    pauseAfterCheckMs: number[];
    resumed: boolean;
    holdingDraft: boolean;
    discardedDraft: boolean;
    stopped: string[];
    steered: string[];
    cancelled: string[];
    closed: boolean;
  };
  startPending: (id: string, turnId: string) => void;
  releaseDraft: () => void;
  holdSpeech: (wav: string, deliver?: boolean | "confirm action") => Promise<void>;
  releaseSpeech: () => void;
  hearAs: (text: string | null) => void;
  finishWork: () => void;
  askToConfirm: () => void;
  tracks: () => number;
  speak: (wav: string, continuation?: string, waitForEnd?: boolean) => Promise<void>;
}

declare global {
  interface Window {
    testScreenSession: TestSession;
    sampleScreen: (session: ScreenAskSession, capture: number) => Promise<string>;
  }
}

const question = quick
  ? spoken(
      "Please open the settings on this computer and look for the button that changes the color of the application window and check that the other display options stay the same before you turn on dark mode.",
      148,
    )
  : spoken("Please open the settings and turn on dark mode.", 175);
const stop = spoken("Stop.", 95);
const end = process.argv.includes("--voice-end") ? spoken("Close Glide.", 130) : null;
const direction = quick ? spoken("Left.", 165) : "";
const moves = quick ? spoken("Right, down, left, up.", 190) : "";
const goUp = quick ? spoken("Go up.", 165) : "";
const parts = [spoken("Check my calendar.", 160), spoken("Look for Monday.", 155)] as const;
const client = await connectChannelE2e(name, service);
const { page } = client;
const surface = {
  name: "screen-session-test",
  url: new URL("/screen-session-test?surface=screen-ask", page.url()).href,
};
const failed: string[] = [];
page.on("pageerror", (error) => failed.push(error.message));
const bounds = { width: 940, height: 680, x: 0, y: 0 };
const glide: GlidePreferences = { ...DEFAULT_GLIDE_PREFERENCES, input: "muted" };
const panel = quick ? { x: 282, y: 8, width: 376, height: 196 } : { x: 425, y: 100, width: 432, height: 360 };
try {
  const target = await page.evaluate(
    async (glideId) => {
      const api = window.openbot;
      const server = (await api.servers.list()).find((item) => item.active);
      if (server?.state !== "online") throw new Error("The development server is offline.");
      if (
        server.kind === "remote" &&
        !["localhost", "127.0.0.1", "[::1]"].includes(new URL(server.apiUrl ?? "").hostname)
      )
        throw new Error("Join the local development server first.");
      const settings = await api.voice.getSettings();
      if (!settings.modelId?.startsWith("parakeet-") || (await api.voice.getServer())?.routes.dictation)
        throw new Error("This check uses the local Parakeet model.");
      const agentId = glideId ?? (await api.agent.listAgents(server.id))[0]?.id;
      if (!agentId) throw new Error("No test agent.");
      const denied = await api.screenAsk.captureSession().then(
        () => false,
        () => true,
      );
      return { kind: server.kind, serverId: server.id, serverName: server.name, agentId, denied };
    },
    quick ? GLIDE_USAGE_ID : null,
  );
  assert.equal(target.kind, service === "app" ? "local" : "remote");
  assert.ok(target.denied);
  if (quick) {
    for (const helper of glidePanels(page)) {
      if ((await helper.getByRole("application").count()) || (await helper.getByRole("region").count()))
        throw new Error("Close the current screen panel before this test.");
    }
    await openTestGlide(page);
    const helper = await glideOpenPanel(page);
    try {
      await helper.getByRole("region", { name: "Glide", exact: true }).waitFor();
      const entry = await glideTextField(helper);
      await entry.fill("Check the draft");
      await glideWaitForInputBubble(helper);
      if (process.argv.includes("--pictures"))
        await helper.screenshot({ path: resolve(out, "typing.png"), omitBackground: true, animations: "disabled" });
      const closed = helper.waitForEvent("close");
      await helper.keyboard.press("Escape").catch((error) => {
        if (!helper.isClosed()) throw error;
      });
      await closed;
    } finally {
      if (!helper.isClosed()) await helper.close();
    }
  }
  await page.exposeFunction("sampleScreen", (session: ScreenAskSession, capture: number) => {
    assert.equal(session.serverId, target.serverId);
    assert.equal(session.agentId, target.agentId);
    const bgra = new Uint8Array(bounds.width * bounds.height * 4);
    new Uint32Array(bgra.buffer).fill(0xff00ff00 + capture);
    const cropped = screenSessionImage({ ...bounds, bgra }, session, bounds, panel);
    return Buffer.from(cropped.bgra).toString("base64");
  });
  const frame = await openTestFrame(page, { ...surface, width: bounds.width, height: bounds.height });
  await frame.evaluate(
    async ({ target, panel, quick, glide }) => {
      const api = window.parent.openbot;
      const { serverId, serverName, agentId } = target;
      const agent = {
        id: agentId,
        name: "Ada",
        title: "Test",
        description: "",
        avatarSeed: "Ada",
        avatarColor: null,
        avatarHue: null,
        avatarUrl: null,
      };
      const workspace = { agents: [agent], agentId, serverId, serverName, shortcut: null, glide };
      const width = innerWidth;
      const height = innerHeight;
      const bgra = new Uint8Array(width * height * 4);
      new Uint32Array(bgra.buffer).fill(0xff133153);
      let session: ScreenAskSession | undefined;
      const context = new AudioContext();
      const streams: MediaStream[] = [];
      let microphone: MediaStreamAudioDestinationNode;
      navigator.mediaDevices.getUserMedia = async () => {
        await context.resume();
        microphone = context.createMediaStreamDestination();
        const tone = context.createOscillator();
        const gain = context.createGain();
        gain.gain.value = 0.0004;
        tone.connect(gain).connect(microphone);
        tone.start();
        streams.push(microphone.stream);
        results.streams++;
        return microphone.stream;
      };
      const results: TestSession["results"] = {
        captures: 0,
        confirmations: 0,
        privateRequests: 0,
        watching: false,
        messages: [],
        images: [],
        transcripts: [],
        recordings: 0,
        streams: 0,
        continuousCommands: 0,
        dictationSamples: [],
        predictions: [],
        pauseAfterCheckMs: [],
        resumed: false,
        holdingDraft: false,
        discardedDraft: false,
        stopped: [],
        steered: [],
        cancelled: [],
        closed: false,
      };
      window.MediaRecorder = class extends MediaRecorder {
        override stop() {
          super.stop();
          results.recordings++;
          recordingEnded?.resolve();
        }
      };
      let publish: ((reply: ScreenAskReplies) => void) | undefined;
      let show: ((view: ScreenAssistantView) => void) | undefined;
      const idle: ScreenAssistantView = {
        busy: false,
        model: "gpt-5.6-terra",
        title: "",
        reply: null,
        marks: [],
        error: null,
        confirmation: null,
      };
      const heldDraft = Promise.withResolvers<void>();
      let speechStarted: ReturnType<typeof Promise.withResolvers<void>> | undefined;
      let recordingEnded: ReturnType<typeof Promise.withResolvers<void>> | undefined;
      let heldSpeech: ReturnType<typeof Promise.withResolvers<void>> | undefined;
      let deliverSpeech: boolean | "confirm action" = false;
      let heardAs: string | null = null;
      let lastCheck = 0;
      let nextWords: string | undefined;
      let releaseCheck: (() => void) | undefined;
      window.testScreenSession = {
        results,
        releaseDraft: heldDraft.resolve,
        holdSpeech: async (wav, deliver = false) => {
          deliverSpeech = deliver;
          speechStarted = Promise.withResolvers<void>();
          heldSpeech = Promise.withResolvers<void>();
          recordingEnded = Promise.withResolvers<void>();
          await window.testScreenSession.speak(wav);
          await Promise.all([speechStarted.promise, recordingEnded.promise]);
          recordingEnded = undefined;
        },
        releaseSpeech: () => {
          heldSpeech?.resolve();
          heldSpeech = undefined;
          speechStarted = undefined;
        },
        hearAs: (text) => {
          heardAs = text;
        },
        finishWork: () => show?.(idle),
        askToConfirm: () => show?.({ ...idle, confirmation: { requestId: "draft", text: "Send the draft?" } }),
        startPending(deliveryId, turnId) {
          if (!publish) throw new Error("Missing session listener.");
          publish({
            agentId,
            serverId,
            messageId: "1",
            messages: [],
            state: "working",
            wait: null,
            running: { deliveryId, turnId },
          });
        },
        tracks: () =>
          streams.flatMap((stream) => stream.getTracks()).filter((track) => track.readyState === "live").length,
        speak: async (wav, continuation, waitForEnd) => {
          nextWords = continuation;
          const source = context.createBufferSource();
          source.buffer = await context.decodeAudioData(Uint8Array.fromBase64(wav).buffer);
          source.connect(microphone);
          source.start(context.currentTime + 0.4);
          if (waitForEnd)
            await new Promise<void>((done) => source.addEventListener("ended", () => done(), { once: true }));
        },
      };
      window.close = () => {
        results.closed = true;
      };
      function delivery(id: string, turnId: string | null): QueueDelivery {
        return {
          id,
          turnId,
          messageId: id,
          recipientAgentId: agentId,
          sender: { kind: "user" },
          text: "Test",
          attachments: [],
          replyToMessageId: null,
          status: turnId ? "running" : "queued",
          position: null,
          error: null,
          createdAt: new Date().toISOString(),
        };
      }
      const testAgent: OpenBotDesktopApi["agent"] = {
        ...api.agent,
        importAttachmentData: async (files, server) => {
          const data = files[0];
          if (!data || server !== serverId || !session) throw new Error("Missing session image.");
          const image = await createImageBitmap(new Blob([Uint8Array.from(data.bytes)], { type: "image/png" }));
          const canvas = document.createElement("canvas");
          canvas.width = image.width;
          canvas.height = image.height;
          const drawing = canvas.getContext("2d");
          if (!drawing) throw new Error("No drawing context.");
          drawing.drawImage(image, 0, 0);
          const first = drawing.getImageData(1, 1, 1, 1).data;
          const last = quick
            ? drawing.getImageData(panel.x + 1, panel.y + 1, 1, 1).data
            : drawing.getImageData(image.width - 3, image.height - 3, 1, 1).data;
          results.images.push([image.width, image.height, ...first, ...last]);
          image.close();
          const drafts = await api.agent.importAttachmentData(files, server);
          if (results.messages.length === 3) {
            results.holdingDraft = true;
            await heldDraft.promise;
          }
          return drafts;
        },
        discardDraftAttachment: async (id, server) => {
          await api.agent.discardDraftAttachment(id, server);
          results.discardedDraft = true;
        },
        sendMessage: async (message, server) => {
          const draft = message.attachmentDraftIds?.[0];
          if (server !== serverId || message.agentId !== agentId || Boolean(draft) !== Boolean(session))
            throw new Error("Unexpected destination or attachment.");
          if (draft) await api.agent.discardDraftAttachment(draft, serverId);
          else results.privateRequests++;
          results.messages.push(message.text);
          const id = String(results.messages.length);
          return { messageId: id, deliveries: [{ id, recipientAgentId: agentId, status: "queued", position: 1 }] };
        },
        listActiveQueues: async () =>
          results.stopped.includes("resumed")
            ? { queues: [], omitted: [] }
            : results.stopped.length
              ? {
                  queues: [
                    {
                      agentId,
                      deliveries: [delivery("other", "unrelated"), { ...delivery("3", null), status: "starting" }],
                    },
                  ],
                  omitted: [],
                }
              : null,
        listQueue: async () => ({
          agentId,
          deliveries: [delivery("other", "unrelated"), delivery("1", "ours"), delivery("2", null)],
        }),
        interrupt: async ({ turnId }) => {
          results.stopped.push(turnId);
        },
        cancelQueuedMessage: async ({ deliveryId }) => {
          results.cancelled.push(deliveryId);
        },
        steerQueuedMessage: async ({ expectedTurnId, deliveryId }) => {
          results.steered.push(`${expectedTurnId}-${deliveryId}`);
        },
      };
      function resize(width: number, height: number) {
        const frame = parent.document.querySelector<HTMLIFrameElement>('iframe[name="screen-session-test"]');
        if (!frame) throw new Error("Missing test frame.");
        frame.style.width = `${width}px`;
        frame.style.height = `${height}px`;
      }
      window.openbot = {
        ...api,
        voice: {
          ...api.voice,
          getSpeechSettings: async () => ({
            ...(await api.voice.getSpeechSettings()),
            smartTurn: true,
            turnPauseMs: 2000,
          }),
          transcribe: async (input) => {
            if (heardAs !== null) return { text: heardAs };
            if (heldSpeech) {
              const deliver = deliverSpeech;
              speechStarted?.resolve();
              await heldSpeech.promise;
              if (deliver === "confirm action") return { text: deliver };
              if (!deliver) return { text: "Discard this request." };
            }
            results.pauseAfterCheckMs.push(Math.round(performance.now() - lastCheck));
            results.dictationSamples.push((input.audio.byteLength - 44) / 2);
            const result = await api.voice.transcribe(input);
            results.transcripts.push(result.text);
            return result;
          },
          predictTurnEnd: async (pcm) => {
            lastCheck = performance.now();
            if (nextWords) {
              const late = Promise.withResolvers<number>();
              releaseCheck = () => late.resolve(1);
              await window.testScreenSession.speak(nextWords);
              return late.promise;
            }
            if (releaseCheck) {
              results.resumed = true;
              releaseCheck();
              releaseCheck = undefined;
              return 0;
            }
            const value = await api.voice.predictTurnEnd(pcm);
            results.predictions.push(value);
            return value;
          },
        },
        agent: testAgent,
        screenAsk: {
          ...api.screenAsk,
          onModeChange: () => () => {},
          dismissMode: async () => {
            results.closed = true;
          },
          takeSnapshot: async () => {
            if (quick) {
              resize(panel.width, 64);
              return { mode: "quick", workspace: { serverId, serverName, glide } };
            }
            return {
              workspace,
              image: { width, height, bgra },
              workArea: { x: 0, y: 0, width, height },
              cursor: { x: 125, y: 105 },
            };
          },
          onAssistantView: (listener) => {
            show = listener;
            return () => {
              show = undefined;
            };
          },
          assistantCommand: async (command) => {
            if (!quick || !show) throw new Error("No live screen assistant.");
            if (command.kind === "prepare" || command.kind === "speech") return;
            if (command.kind === "say") {
              results.messages.push(command.text);
              if (!session) results.privateRequests++;
              show({
                ...idle,
                busy: Boolean(session),
                title: session ? "Change appearance" : "",
                reply: { text: "Ready", color: "#ffffff", size: 16 },
              });
            } else if (command.kind === "accept" || command.kind === "dismiss") {
              if (command.requestId !== "draft") throw new Error("Wrong confirmation.");
              results.steered.push(command.kind);
              show(idle);
            } else show(idle);
          },
          setIncludeScreen: async (enabled) => {
            if (!quick) throw new Error("Cannot change a fixed selection.");
            if (window.testScreenSession.tracks() !== 0) throw new Error("The microphone must pause during consent.");
            if (!enabled) {
              session = undefined;
              return false;
            }
            results.confirmations++;
            session = { serverId, agentId, area: { x: 0, y: 0, width, height }, covers: [] };
            return true;
          },
          ready: async () => undefined,
          rememberDraft: async () => undefined,
          onReplies: (listener) => {
            publish = listener;
            return () => {
              publish = undefined;
            };
          },
          startSession: async (input) => {
            results.confirmations++;
            if (results.confirmations === 1) return false;
            session = input;
            resize(panel.width, panel.height);
            return true;
          },
          captureSession: async () => {
            if (!session) throw new Error("No screen session.");
            const pixels = await window.sampleScreen(session, ++results.captures);
            return { ...session.area, bgra: Uint8Array.fromBase64(pixels) };
          },
          setCompact: async (size) => {
            if (size === "typing") resize(panel.width, 116);
            else if (size === "typing-expanded") resize(panel.width, 248);
            else if (!size) resize(panel.width, panel.height);
            else if (quick) resize(panel.width, 64);
            else resize(380, 128);
          },
          showChat: async (request) => {
            if (request.agentId !== agentId || request.serverId !== serverId || (request.selection === null) !== quick)
              throw new Error("Wrong chat target.");
            results.watching = true;
          },
          stopControl: async () => {
            results.stopped.push("computer");
            show?.(idle);
          },
        },
      };
      const entry = "/src/helper.tsx";
      await import(entry);
    },
    { target, panel, quick, glide },
  );
  page.setDefaultTimeout(15_000);
  const composer = frame.getByRole("textbox");
  const unmute = frame.getByRole("button", { name: "Open microphone" });
  const mute = frame.getByRole("button", { name: "Mute the microphone" });
  const endSession = async () => {
    if (end) {
      await unmute.click();
      await frame.waitForFunction(() => window.testScreenSession.tracks() === 1);
      await frame.evaluate((wav) => window.testScreenSession.speak(wav), end);
    } else await frame.getByRole("button", { name: "Close Glide", exact: true }).click();
    await frame.waitForFunction(() => window.testScreenSession.results.closed);
  };
  if (quick) {
    const picture = async (file: string) => {
      if (!process.argv.includes("--pictures")) return;
      await page.locator('iframe[name="screen-session-test"]').screenshot({
        path: resolve(out, file),
        omitBackground: true,
        animations: "disabled",
        style:
          'html:has(iframe[name="screen-session-test"]),body:has(>iframe[name="screen-session-test"]){background:transparent!important}body:has(>iframe[name="screen-session-test"]) > :not(iframe){visibility:hidden!important}',
      });
    };
    const speakWhileWaiting = async (wav: string) => {
      const before = await frame.evaluate(() => window.testScreenSession.results.recordings);
      await frame.evaluate((audio) => window.testScreenSession.speak(audio), wav);
      await frame.waitForFunction((previous) => window.testScreenSession.results.recordings > previous, before, {
        timeout: 6500,
      });
    };
    const sayAs = async (text: string) => {
      await frame.evaluate((text) => window.testScreenSession.hearAs(text), text);
      await frame.evaluate((wav) => window.testScreenSession.speak(wav), direction);
      await frame.waitForFunction((text) => window.testScreenSession.results.messages.at(-1) === text, text);
      await frame.evaluate(() => window.testScreenSession.hearAs(null));
    };
    await frame.getByRole("tab", { name: "Push to talk" }).waitFor();
    assert.equal(await frame.evaluate(() => window.testScreenSession.tracks()), 0);
    await frame.waitForFunction(() => window.testScreenSession.results.confirmations === 1);
    await unmute.waitFor();
    assert.equal(await frame.evaluate(() => window.testScreenSession.tracks()), 0);
    await unmute.click();
    await mute.waitFor();
    await frame.waitForFunction(() => window.testScreenSession.tracks() === 1);
    await mute.click();
    await frame.waitForFunction(() => window.testScreenSession.tracks() === 0);
    await unmute.click();
    await frame.waitForFunction(() => window.testScreenSession.tracks() === 1);
    await sayAs("What changed?");
    await mute.click();
    await frame.waitForFunction(() => window.testScreenSession.tracks() === 0);
    await unmute.click();
    await frame.waitForFunction(() => window.testScreenSession.tracks() === 1);
    await page.mouse.move(650, 510);
    await picture("listening.png");
    await frame.evaluate((wav) => window.testScreenSession.speak(wav), question);
    await frame.waitForFunction(() => window.testScreenSession.results.messages.length === 2, undefined, {
      timeout: 40_000,
    });
    await frame.waitForFunction(() => window.testScreenSession.tracks() === 1);
    await picture("working.png");
    await frame.evaluate((wav) => window.testScreenSession.speak(wav), stop);
    await frame.waitForFunction(() => window.testScreenSession.results.stopped.length > 0);
    await frame.waitForFunction(() => window.testScreenSession.tracks() === 1);
    const streamCount = await frame.evaluate(() => window.testScreenSession.results.streams);
    await frame.evaluate((wav) => window.testScreenSession.holdSpeech(wav, true), direction);
    for (const wav of [moves, goUp]) await speakWhileWaiting(wav);
    assert.equal(await frame.evaluate(() => window.testScreenSession.results.messages.length), 2);
    await frame.evaluate(() => window.testScreenSession.releaseSpeech());
    await frame.waitForFunction(() => window.testScreenSession.results.messages.length === 5);
    assert.equal(await frame.evaluate(() => window.testScreenSession.results.streams), streamCount);
    assert.equal(await frame.evaluate(() => window.testScreenSession.tracks()), 1);
    await frame.evaluate(() => {
      window.testScreenSession.results.continuousCommands = window.testScreenSession.results.messages.length - 2;
    });
    await frame.evaluate((wav) => window.testScreenSession.holdSpeech(wav), direction);
    await speakWhileWaiting(goUp);
    await frame.getByRole("button", { name: "Stop", exact: true }).click();
    await frame.waitForFunction(() => window.testScreenSession.results.stopped.length === 2);
    await frame.evaluate(() => window.testScreenSession.releaseSpeech());
    await frame.evaluate((wav) => window.testScreenSession.holdSpeech(wav), direction);
    await speakWhileWaiting(goUp);
    await mute.click();
    await frame.waitForFunction(() => window.testScreenSession.tracks() === 0);
    await frame.evaluate(() => window.testScreenSession.releaseSpeech());
    await unmute.click();
    await frame.waitForFunction(() => window.testScreenSession.tracks() === 1);
    await frame.evaluate((wav) => window.testScreenSession.holdSpeech(wav, "confirm action"), direction);
    await speakWhileWaiting(goUp);
    await frame.evaluate(() => window.testScreenSession.askToConfirm());
    const confirm = frame.getByRole("button", { name: "Confirm", exact: true }).last();
    await confirm.waitFor();
    await frame.evaluate(() => window.testScreenSession.releaseSpeech());
    assert.equal(await frame.evaluate(() => window.testScreenSession.results.messages.length), 5);
    await picture("confirmation.png");
    await frame.getByRole("button", { name: "Cancel" }).click();
    await confirm.waitFor({ state: "hidden" });
    await frame.evaluate(() => window.testScreenSession.askToConfirm());
    await confirm.click();
    await frame.waitForFunction(() => window.testScreenSession.tracks() === 1);
    await sayAs("Text only.");
    await frame.evaluate(() => window.testScreenSession.finishWork());
    await mute.click();
    await frame.getByRole("tab", { name: "Push to talk" }).click();
    const pad = frame.getByRole("button", { name: "Hold to talk" });
    await pad.focus();
    await page.keyboard.down("Space");
    try {
      await frame.waitForFunction(() => window.testScreenSession.tracks() === 1);
      await frame.evaluate((wav) => window.testScreenSession.speak(wav, undefined, true), moves);
      assert.equal(await frame.evaluate(() => window.testScreenSession.results.messages.length), 6);
    } finally {
      await page.keyboard.up("Space");
    }
    await frame.waitForFunction(() => window.testScreenSession.tracks() === 0);
    await frame.waitForFunction(() => window.testScreenSession.results.messages.length === 7);
    if (end) {
      await frame.getByRole("tab", { name: "Open microphone" }).click();
      await mute.click();
    } else {
      await frame.getByRole("button", { name: "Stop", exact: true }).click();
      await frame.waitForFunction(() => window.testScreenSession.results.stopped.length === 3);
    }
    await endSession();
    assert.equal(await frame.evaluate(() => window.testScreenSession.tracks()), 0);
    const results = await frame.evaluate(() => window.testScreenSession.results);
    assert.deepEqual(results.steered, ["dismiss", "accept"]);
    assert.equal(results.confirmations, 1);
    assert.equal(results.messages.length, 7);
    assert.ok(!results.messages.includes("confirm action"));
    assert.ok(Math.max(...results.dictationSamples) > 128000);
    assert.equal(results.messages[0], "What changed?");
    assert.match(results.messages[1] ?? "", /settings.*dark mode/i);
    assert.match(results.messages[2] ?? "", /^left[.!?]?$/iu);
    assert.match(results.messages[3] ?? "", /right.*down.*left.*up/iu);
    assert.match(results.messages[4] ?? "", /^go up[.!?]?$/iu);
    assert.equal(results.messages[5], "Text only.");
    assert.match(results.messages[6] ?? "", /right.*down.*left.*up/iu);
    assert.ok(results.predictions.some((value) => value !== null && value >= 0.7));
    assert.deepEqual(results.stopped, Array(end ? 2 : 3).fill("computer"));
    assert.equal(results.privateRequests, 0);
    assert.equal(results.watching, false);
    assert.equal(results.captures, 0);
    assert.deepEqual(failed, []);
    writeReport(name, {
      passed: true,
      server: target.kind,
      nativeQuickLaunch: true,
      screenAllowedWhileMuted: true,
      mainWindowDenied: target.denied,
      ...results,
    });
  } else {
    const surface = frame.getByRole("application", { name: "Ask about the screen" });
    await surface.waitFor();
    const rect = await surface.boundingBox();
    assert.ok(rect);
    await page.mouse.move(rect.x + 98, rect.y + 75);
    await page.mouse.down();
    await page.mouse.move(rect.x + 482, rect.y + 267, { steps: 4 });
    await page.mouse.up();
    const start = frame.getByRole("button", { name: "Start Glide" });
    await start.click();
    await frame.waitForFunction(() => window.testScreenSession.results.confirmations === 1);
    assert.equal(await frame.evaluate(() => window.testScreenSession.tracks()), 0);
    await start.click();
    await frame.waitForFunction(() => window.testScreenSession.tracks() === 1);
    await mute.click();
    await frame.waitForFunction(() => window.testScreenSession.tracks() === 0);
    await unmute.click();
    await frame.waitForFunction(() => window.testScreenSession.tracks() === 1);
    assert.equal(await frame.evaluate(() => window.testScreenSession.results.captures), 0);
    if (process.argv.includes("--pictures"))
      await page.locator('iframe[name="screen-session-test"]').screenshot({ path: resolve(out, "listening.png") });
    await composer.fill("What changed?");
    await frame.getByRole("button", { name: "Hide chat" }).click();
    const expand = frame.getByRole("button", { name: "Show chat" });
    await expand.waitFor();
    assert.equal(await frame.evaluate(() => window.testScreenSession.tracks()), 1);
    if (process.argv.includes("--pictures"))
      await page.locator('iframe[name="screen-session-test"]').screenshot({ path: resolve(out, "compact.png") });
    await frame.evaluate((wav) => window.testScreenSession.speak(wav), question);
    await frame.waitForFunction((count) => window.testScreenSession.results.messages.length === count, 1);
    await expand.click();
    await composer.waitFor();
    assert.equal(await composer.innerText(), "What changed?");
    await frame.getByRole("button", { name: "Send", exact: true }).click();
    await frame.waitForFunction(() => window.testScreenSession.results.steered.length > 0);
    if (process.argv.includes("--pictures"))
      await page.locator('iframe[name="screen-session-test"]').screenshot({ path: resolve(out, "conversation.png") });
    await frame.evaluate((wav) => window.testScreenSession.speak(wav), stop);
    await frame.waitForFunction(() => window.testScreenSession.results.stopped.length > 0);
    await frame.waitForFunction(() => window.testScreenSession.tracks() === 0);
    assert.equal(await frame.evaluate(() => window.testScreenSession.results.captures), 2);
    await unmute.click();
    await frame.waitForFunction(() => window.testScreenSession.tracks() === 1);
    await frame.evaluate(([first, last]) => window.testScreenSession.speak(first, last), parts);
    await frame.waitForFunction(() => window.testScreenSession.results.messages.length === 3);
    await frame.getByRole("button", { name: "Stop", exact: true }).click();
    await unmute.waitFor();
    await frame.evaluate(() => {
      window.testScreenSession.startPending("other", "unrelated");
      window.testScreenSession.startPending("3", "resumed");
    });
    await frame.waitForFunction(() => window.testScreenSession.results.stopped.includes("resumed"));
    await frame.waitForFunction(() => window.testScreenSession.tracks() === 0);
    await composer.fill("Do not send this draft.");
    await frame.getByRole("button", { name: "Send", exact: true }).click();
    await frame.waitForFunction(() => window.testScreenSession.results.holdingDraft);
    await frame.getByRole("button", { name: "Stop", exact: true }).click();
    await frame.evaluate(() => window.testScreenSession.releaseDraft());
    await frame.waitForFunction(() => window.testScreenSession.results.discardedDraft);
    assert.equal(await composer.innerText(), "Do not send this draft.");
    await endSession();
    const results = await frame.evaluate(() => window.testScreenSession.results);
    assert.ok(results.watching);
    assert.equal(results.messages.length, 3);
    assert.match(results.messages[0] ?? "", /settings/i);
    assert.equal(results.messages[1], "What changed?");
    assert.ok(results.predictions.some((value) => value !== null && value >= 0.7));
    assert.equal(results.captures, 4);
    assert.ok(results.discardedDraft);
    assert.ok(results.resumed);
    assert.match(results.transcripts[1] ?? "", /^stop[.!?]?$/iu);
    assert.match(results.messages[2] ?? "", /calendar.*Monday/i);
    assert.ok((results.pauseAfterCheckMs[0] ?? Infinity) < 1200);
    assert.ok((results.pauseAfterCheckMs[2] ?? 0) > 1450);
    assert.deepEqual(results.steered, ["ours-2"]);
    assert.deepEqual(results.cancelled, ["2"]);
    assert.deepEqual(results.stopped.sort(), ["computer", "computer", "ours", "resumed"]);
    const size = [384, 192];
    assert.deepEqual(
      results.images,
      Array.from({ length: results.captures }, (_, i) => [...size, 0, 255, i + 1, 255, 0, 0, 0, 255]),
    );
    assert.deepEqual(failed, []);
    writeReport(name, {
      passed: true,
      server: target.kind,
      nativeQuickLaunch: quick,
      mainWindowDenied: target.denied,
      ...results,
    });
  }
} catch (error) {
  const frame = page.frame({ name: surface.name });
  const result = await frame?.evaluate(() => window.testScreenSession?.results).catch(() => undefined);
  const controls = await frame
    ?.locator("body")
    .ariaSnapshot()
    .catch(() => undefined);
  writeReport(name, { passed: false, result, failed, controls });
  throw error;
} finally {
  await removeTestFrame(page, surface);
  await client.close();
}
process.exit(0);
