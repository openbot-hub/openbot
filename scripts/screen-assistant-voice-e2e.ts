import assert from "node:assert/strict";
import { mkdirSync } from "node:fs";
import { resolve } from "node:path";
import {
  DEFAULT_GLIDE_PREFERENCES,
  DEFAULT_SPEECH_SETTINGS,
  DEFAULT_VOICE_SETTINGS,
  type GlideInput,
  SCREEN_ASSISTANT_QUEUE_LIMIT,
  type ScreenAskModeChange,
  type ScreenAssistantView,
} from "@openbot/contracts/ipc";
import { connectChannelE2e, writeReport } from "./channel-e2e-support";
import { glideWaitForInputBubble, openTestFrame, removeTestFrame } from "./glide-panel-e2e-support";

type EventKind = "start" | "end" | "cancel" | "recorded" | "transcribe" | "say" | "stop" | "close";

interface VoiceEvent {
  kind: EventKind;
  at: number;
  id?: number;
  text?: string;
}

interface GlideVoice {
  events: VoiceEvent[];
  ready: () => boolean;
  tracks: () => number;
  speak: (resume: boolean) => number;
  talk: () => number;
  hush: () => void;
  release: (text: string | null) => void;
  submission: () => string | undefined;
  respond: (queued: number | null) => void;
  reopen: (input?: GlideInput, screen?: boolean) => void;
  sharing: () => boolean;
  dismiss: () => void;
  work: (title: string) => void;
  ask: (text: string) => void;
  blocked: () => number;
  hold: (held: boolean) => void;
  saved: () => string | undefined;
  checkSlowly: () => void;
  endCheck: (phase: "ready" | "error") => void;
  dispose: () => Promise<void>;
}

declare global {
  interface Window {
    glideVoice: GlideVoice;
  }
}

const name = "screen-assistant-voice";
const client = await connectChannelE2e(name);
const { page } = client;
const surface = {
  name: "glide-voice-test",
  url: new URL("/glide-voice-test?surface=screen-ask", page.url()).href,
};
const failures: string[] = [];
const checks: string[] = [];
let passed = false;
let events: VoiceEvent[] = [];
page.on("pageerror", (error) => failures.push(error.name));
try {
  const frame = await openTestFrame(page, { ...surface, width: 336, height: 81 });
  await frame.evaluate(
    async ({ voiceSettings, speechSettings, preferences }) => {
      const readStorage = Storage.prototype.getItem;
      Storage.prototype.getItem = function (key) {
        if (key === "openbot:glide-talk-key") return JSON.stringify({ code: "KeyG" });
        if (key === "openbot:glide-preferences")
          return JSON.stringify({
            input: "invalid",
            screen: false,
            model: "gpt 6",
            replyColor: "invalid",
          });
        return readStorage.call(this, key);
      };
      let saved: string | undefined;
      const writeStorage = Storage.prototype.setItem;
      Storage.prototype.setItem = function (key, value) {
        if (key === "openbot:glide-preferences") saved = value;
        else writeStorage.call(this, key, value);
      };
      const api = window.parent.openbot;
      const audio = new AudioContext();
      const tone = audio.createOscillator();
      const gain = audio.createGain();
      const floor = 0.0004;
      const toneLevel = 1_000;
      gain.gain.value = floor;
      tone.connect(gain);
      tone.start();
      const streams: MediaStream[] = [];
      const events: VoiceEvent[] = [];
      const pending: ReturnType<typeof Promise.withResolvers<string>>[] = [];
      const stamp = (kind: EventKind, id?: number, text?: string) => {
        events.push({
          kind,
          at: Math.round(performance.now()),
          ...(id !== undefined ? { id } : {}),
          ...(text ? { text } : {}),
        });
      };
      let blocked = 0;
      const unexpected = async () => {
        blocked++;
        throw new Error("Unexpected screen, speech service or agent request.");
      };
      let calibrated = false;
      let remaining = 0;
      let resume = false;
      const pulse = () => {
        remaining = 4;
        gain.gain.value = 0.18;
      };
      const read = AnalyserNode.prototype.getFloatTimeDomainData;
      AnalyserNode.prototype.getFloatTimeDomainData = function (samples) {
        read.call(this, samples);
        const loud = samples.some((sample) => Math.abs(sample) > 0.02);
        if (!loud && samples.some((sample) => Math.abs(sample) > 0.0001)) calibrated = true;
        if (loud && remaining && --remaining === 0) gain.gain.value = floor;
      };
      navigator.mediaDevices.getUserMedia = async () => {
        await audio.resume();
        calibrated = false;
        gain.gain.value = floor;
        const output = audio.createMediaStreamDestination();
        gain.connect(output);
        streams.push(output.stream);
        return output.stream;
      };
      window.MediaRecorder = class extends MediaRecorder {
        override stop() {
          super.stop();
          stamp("recorded");
        }
      };
      const tracks = () =>
        streams.flatMap((stream) => stream.getTracks()).filter((track) => track.readyState === "live");
      let submitted: { text: string; receipt: ReturnType<typeof Promise.withResolvers<void>> } | undefined;
      let notify: ((view: ScreenAssistantView) => void) | undefined;
      let modeChange: ((change: ScreenAskModeChange) => void) | undefined;
      let closeId = 0;
      let slowCheck: ReturnType<typeof Promise.withResolvers<"ready" | "error">> | undefined;
      let sharing = false;
      const dismiss = () => modeChange?.({ mode: "closing", id: ++closeId });
      const publish = (busy: boolean, queued: number, title = "") => {
        notify?.({ busy, queued, title, confirmation: null, error: null, marks: [], model: "", reply: null });
      };
      window.glideVoice = {
        events,
        tracks: () => tracks().length,
        ready: () => calibrated && tracks().length === 1,
        speak: (continuation) => {
          resume = continuation;
          pulse();
          return events.length;
        },
        talk: () => {
          remaining = Number.POSITIVE_INFINITY;
          gain.gain.value = 0.18;
          return events.length;
        },
        hush: () => {
          remaining = 0;
          gain.gain.value = floor;
        },
        release: (text) => {
          const request = pending.shift();
          if (!request) throw new Error("No pending transcription.");
          if (text === null) request.reject(new Error("Fixture transcription failure."));
          else request.resolve(text);
        },
        submission: () => submitted?.text,
        respond: (queued) => {
          if (!submitted) throw new Error("Missing submission.");
          const { receipt } = submitted;
          submitted = undefined;
          if (queued === null) receipt.reject(new Error("Fixture delivery failure."));
          else {
            publish(true, queued);
            receipt.resolve();
          }
        },
        blocked: () => blocked,
        hold: (held) => modeChange?.({ mode: "talk", held }),
        saved: () => saved,
        checkSlowly: () => {
          slowCheck = Promise.withResolvers<"ready" | "error">();
        },
        endCheck: (phase) => slowCheck?.resolve(phase),
        dismiss,
        work: (title) => publish(!!title, 0, title),
        ask: (text) =>
          notify?.({
            busy: false,
            queued: 0,
            title: "",
            confirmation: { requestId: crypto.randomUUID(), text },
            error: null,
            marks: [],
            model: "",
            reply: null,
          }),
        sharing: () => sharing,
        reopen: (input, screen = false) => {
          sharing = false;
          window.frameElement?.setAttribute("height", "81");
          const start = { ...workspace, glide: { ...workspace.glide, screen, ...(input && { input }) } };
          modeChange?.({ mode: "quick", workspace: start, topInset: 33 });
        },
        dispose: async () => {
          submitted?.receipt.resolve();
          for (const request of pending) request.resolve("");
          for (const track of tracks()) track.stop();
          await audio.close();
        },
      };
      const workspace = {
        serverId: "local",
        serverName: "Fixture",
        modeShortcut: { ctrl: true, alt: true, shift: false, meta: false, code: "Space" } as const,
        glide: { ...preferences, input: "muted" as const, screen: true },
      };
      const model = { modelId: "parakeet-tdt-0.6b-v3", phase: "ready", progress: null, message: null } as const;
      window.openbot = {
        ...api,
        agent: { ...api.agent, sendMessage: unexpected, importAttachmentData: unexpected },
        voice: {
          ...api.voice,
          getServer: async () => null,
          getSettings: async () => ({ ...voiceSettings, modelId: model.modelId, saved: true }),
          getSpeechSettings: async () => ({ ...speechSettings, smartTurn: true }),
          getModelStatuses: () => new Promise<never>(() => undefined),
          prepareModel: async () => {
            document.documentElement.dataset.modelWakes = String(events.filter(({ kind }) => kind === "start").length);
            if (!slowCheck) return model;
            const phase = await slowCheck.promise;
            slowCheck = undefined;
            return phase === "ready" ? model : { ...model, phase, message: "Fixture model failure." };
          },
          onModelStatus: () => () => {},
          onSpeechModelStatus: () => () => {},
          predictTurnEnd: async () => 1,
          detectSpeech: async (pcm) =>
            new Int16Array(pcm.slice().buffer).some((sample) => Math.abs(sample) > toneLevel),
          prepareAgent: unexpected,
          keepRecording: unexpected,
          startStream: unexpected,
          transcribe: async ({ audio }) => {
            if (audio.length <= 44 || new TextDecoder().decode(audio.subarray(0, 4)) !== "RIFF") return unexpected();
            const request = Promise.withResolvers<string>();
            pending.push(request);
            stamp("transcribe");
            return { text: await request.promise };
          },
        },
        screenAsk: {
          ...api.screenAsk,
          takeSnapshot: async () => ({ mode: "quick", workspace, topInset: 33 }),
          ready: async () => undefined,
          onModeChange: (listener) => {
            modeChange = listener;
            return () => {
              modeChange = undefined;
            };
          },
          dismissMode: async () => {
            if (tracks().length) return unexpected();
            dismiss();
          },
          modeClosed: async (id) => {
            if (id !== closeId || tracks().length) return unexpected();
            stamp("close", id);
          },
          onReplies: () => () => {},
          onAssistantView: (listener) => {
            notify = listener;
            return () => {
              notify = undefined;
            };
          },
          setIncludeScreen: async (enabled) => {
            sharing = enabled;
            return enabled;
          },
          setCompact: async (size) => {
            const height = size === "typing" ? 125 : size === "typing-expanded" ? 257 : size ? 81 : 213;
            window.frameElement?.setAttribute("height", String(height));
          },
          captureSession: unexpected,
          assistantCommand: async (command) => {
            if (command.kind === "prepare") return;
            if (command.kind === "speech") {
              stamp(command.phase, command.utteranceId);
              if (resume && command.phase === "end") {
                resume = false;
                pulse();
              }
            } else if (command.kind === "say" && command.voice) stamp("say", command.utteranceId, command.text);
            else if (command.kind === "say" && !submitted) {
              const receipt = Promise.withResolvers<void>();
              submitted = { text: command.text, receipt };
              await receipt.promise;
            } else if (command.kind === "clearQueue") publish(true, 0);
            else return unexpected();
          },
          stopControl: async () => {
            stamp("stop");
            publish(false, 0);
          },
        },
      };
      const entry = "/src/helper.tsx";
      await import(entry);
    },
    {
      voiceSettings: DEFAULT_VOICE_SETTINGS,
      speechSettings: DEFAULT_SPEECH_SETTINGS,
      preferences: DEFAULT_GLIDE_PREFERENCES,
    },
  );
  const saved = await frame.evaluate(async () => {
    const preference = "/src/features/screen-ask/glide-preference.ts";
    return (await import(preference)).glidePreferences();
  });
  assert.deepEqual(saved, { ...DEFAULT_GLIDE_PREFERENCES, input: "muted", screen: false });
  checks.push("An old agent choice or an invalid color cannot turn on a muted microphone or screen access.");
  const ready = () => frame.waitForFunction(() => window.glideVoice.ready(), undefined, { timeout: 8000 });
  const read = async () => {
    events = await frame.evaluate(() => window.glideVoice.events);
    return events;
  };
  const wait = async (kind: EventKind, offset: number) => {
    const kinds: EventKind[] = kind === "transcribe" ? ["recorded", kind] : [kind];
    await frame.waitForFunction(
      ({ kinds, offset }) => {
        const heard = window.glideVoice.events.slice(offset);
        return kinds.every((kind) => heard.some((event) => event.kind === kind));
      },
      { kinds, offset },
      { timeout: 8000 },
    );
    return (await read()).slice(offset);
  };
  const besidesRecorded = (rows: VoiceEvent[]) => rows.map(({ kind }) => kind).filter((kind) => kind !== "recorded");
  const speak = (resume = false) => frame.evaluate((resume) => window.glideVoice.speak(resume), resume);
  const release = (text: string | null) => frame.evaluate((text) => window.glideVoice.release(text), text);
  const picture = async (file: string) => {
    if (!process.argv.includes("--pictures")) return;
    const out = resolve(".openbot-build", name);
    mkdirSync(out, { recursive: true });
    await page.locator('iframe[name="glide-voice-test"]').screenshot({ path: resolve(out, file) });
  };
  const mute = frame.getByRole("button", { name: "Mute the microphone" });
  const open = frame.getByRole("button", { name: "Open microphone" });
  await open.click();
  await ready();
  const first = await speak(true);
  const paused = await wait("transcribe", first);
  assert.deepEqual(besidesRecorded(paused), ["start", "end", "end", "transcribe"]);
  const firstId = paused[0]?.id;
  assert.ok(firstId && paused[1]?.id === firstId && paused[2]?.id === firstId);
  checks.push("A pause and resumed speech update the same ID before transcription.");
  await frame.waitForFunction(() => document.documentElement.dataset.modelWakes === "0");
  checks.push("The start of speech wakes the local dictation model before the transcription.");
  const second = await speak();
  const queued = await wait("transcribe", second);
  assert.deepEqual(besidesRecorded(queued), ["start", "end", "transcribe"]);
  const secondId = queued[0]?.id;
  assert.ok(secondId && secondId > firstId && queued[1]?.id === secondId);
  await release("Circle here.");
  await release("Actually, point here.");
  await frame.waitForFunction(() => window.glideVoice.events.filter((event) => event.kind === "say").length === 2);
  assert.deepEqual(
    (await read()).filter((event) => event.kind === "say").map(({ id, text }) => [id, text]),
    [
      [firstId, "Circle here."],
      [secondId, "Actually, point here."],
    ],
  );
  checks.push("A queued correction keeps its own ID and is transcribed while the first transcription is pending.");
  for (const text of ["", "Um.", null]) {
    const offset = await speak();
    await wait("transcribe", offset);
    await release(text);
    const cancelled = await wait("cancel", offset);
    assert.equal(cancelled[0]?.id, cancelled.at(-1)?.id);
  }
  checks.push("Silence, ignored filler and transcription errors cancel the pending ID.");
  const blocked = await speak();
  await wait("transcribe", blocked);
  const next = await speak();
  await wait("transcribe", next);
  const end = frame.getByRole("button", { name: /^(?:Stop|Close Glide)$/ });
  assert.equal(await end.count(), 1);
  await picture("stop.png");
  const talk = frame.getByRole("button", { name: "Mute the microphone" });
  const shown = await talk.evaluate((button) => {
    const visible = (selector: string) => Number(getComputedStyle(button.querySelector(selector) ?? button).opacity);
    return { words: visible(".screen-assistant-talk-row"), wave: visible(".screen-assistant-listening") };
  });
  assert.deepEqual(shown, { words: 0, wave: 1 });
  assert.equal(await frame.getByRole("status").innerText(), "Transcribing voice prompt");
  checks.push("The wave stays on during transcription. The status text is for screen readers only.");
  await frame.getByRole("button", { name: "Stop", exact: true }).dblclick();
  const stopped = await wait("stop", blocked);
  await frame.getByRole("button", { name: "Close Glide", exact: true }).waitFor();
  assert.equal(await end.count(), 1);
  const ids = (rows: VoiceEvent[], kind: EventKind) =>
    rows.filter((event) => event.kind === kind).map((event) => event.id);
  assert.deepEqual(ids(stopped, "cancel"), ids(stopped, "start"));
  await release("Discard after Stop.");
  await release("Discard the queued words.");
  await ready();
  checks.push("One button stops the work and then changes to Close. A double-click on Stop does not close Glide.");
  checks.push("Stop cancels the active and queued IDs before releasing a late transcript.");
  const muted = await speak();
  await wait("transcribe", muted);
  await mute.click();
  await wait("cancel", muted);
  await release("Discard after mute.");
  await frame.waitForFunction(() => window.glideVoice.tracks() === 0);
  const status = frame.getByRole("status");
  await status.waitFor();
  const toolbar = frame.getByRole("region", { name: "Glide" });
  const barWidth = () => frame.locator(".screen-assistant-bar").evaluate((bar) => bar.clientWidth);
  const settledWidth = async (fits: "folded" | "full" | "wave" | "controls") => {
    await frame.locator(".screen-assistant-bar").evaluate(async (bar) => {
      bar.removeAttribute("data-last");
      await new Promise(requestAnimationFrame);
      await new Promise(requestAnimationFrame);
    });
    await frame.waitForFunction(
      (fits) => {
        const bar = document.querySelector<HTMLElement>(".screen-assistant-bar");
        const full = bar?.parentElement?.clientWidth ?? 0;
        if (!bar) return false;
        if (fits === "full") return bar.clientWidth === full && !bar.style.width;
        if (fits === "wave") return bar.style.width === "176px";
        if (fits === "controls") {
          const tools = bar.querySelector(".screen-assistant-fold > *");
          return (
            Boolean(tools) && bar.style.width === `${176 + (tools?.scrollWidth ?? 0)}px` && bar.clientWidth < full - 60
          );
        }
        if (bar.clientWidth >= full - 40 || bar.style.width === "176px") return false;
        if (bar.getAnimations().some((animation) => animation.playState === "running")) return false;
        const last = Number(bar.dataset.last);
        bar.dataset.last = String(bar.clientWidth);
        return last === bar.clientWidth;
      },
      fits,
      { timeout: 3000, polling: 100 },
    );
    return barWidth();
  };
  await settledWidth("full");
  assert.ok(
    await toolbar.evaluate((bar) => {
      const bounds = bar.getBoundingClientRect();
      return bounds.top >= 33 && bounds.bottom <= innerHeight && bounds.height === 36;
    }),
  );
  const shownStatus = open.locator(".screen-assistant-status");
  assert.ok(await shownStatus.evaluate((label) => label.clientWidth > 0 && label.scrollWidth === label.clientWidth));
  const caps = open.locator("kbd");
  assert.equal(await caps.count(), 3);
  if (process.platform === "darwin") {
    const label = await shownStatus.boundingBox();
    const space = await caps.last().boundingBox();
    assert.ok(label && space && space.y >= label.y && space.y + space.height <= label.y + label.height);
  }
  checks.push("The compact toolbar fits below the menu bar and shows the full muted status and the Glide shortcut.");
  await open.click();
  await ready();
  const pill = () =>
    talk.evaluate((button) => {
      const row = button.querySelector(".screen-assistant-talk-row") ?? button;
      const wave = button.querySelector(".screen-assistant-listening") ?? button;
      const label = button.querySelector(".screen-assistant-status") ?? button;
      return {
        words: getComputedStyle(row).opacity,
        wave: getComputedStyle(wave).opacity,
        whole: label.scrollWidth <= label.clientWidth,
      };
    });
  const showsPill = (words: string, wave: string) =>
    frame.waitForFunction(
      ({ words, wave: expected }) => {
        const row = document.querySelector(".screen-assistant-talk-row");
        const wave = document.querySelector(".screen-assistant-listening");
        return row && wave && getComputedStyle(row).opacity === words && getComputedStyle(wave).opacity === expected;
      },
      { words, wave },
      { timeout: 3000 },
    );
  await frame.locator("body").hover({ position: { x: 2, y: 80 } });
  const waveWidth = await settledWidth("wave");
  await showsPill("0", "1");
  await picture("listening.png");
  const modesOff = () =>
    frame.getByRole("tab", { name: "Push to talk" }).evaluate((tab) => tab.closest("[inert]") !== null);
  assert.equal(await modesOff(), true);
  await mute.click();
  const fullWidth = await settledWidth("full");
  await picture("muted.png");
  assert.equal(await modesOff(), false);
  await open.click();
  await ready();
  assert.equal(await settledWidth("wave"), waveWidth);
  await frame.locator("body").hover({ position: { x: 2, y: 80 } });
  checks.push(
    "While Glide listens, the pill shows only the microphone, a short wave and Close. Mute opens the full toolbar.",
  );
  await frame.evaluate(() => window.glideVoice.work("Checking the screen"));
  const longWidth = await settledWidth("folded");
  await showsPill("1", "0");
  await picture("working.png");
  assert.deepEqual(await pill(), { words: "1", wave: "0", whole: true });
  assert.equal(await frame.getByRole("button", { name: "Stop", exact: true }).count(), 1);
  await frame.evaluate(() => window.glideVoice.work("Drawing"));
  await frame.waitForFunction(
    (width) => (document.querySelector(".screen-assistant-bar")?.clientWidth ?? width) < width - 20,
    longWidth,
  );
  assert.ok((await settledWidth("folded")) < longWidth);
  assert.equal(await frame.getByRole("status").innerText(), "Drawing");
  assert.equal((await pill()).whole, true);
  await picture("working-next-step.png");
  await frame.evaluate(() =>
    window.glideVoice.work("A step title that is much too long for the small Glide pill here"),
  );
  await frame.waitForFunction(() => document.querySelector(".screen-assistant-bar[data-cut]"));
  assert.ok((await barWidth()) <= fullWidth);
  await picture("working-long-step.png");
  await frame.evaluate(() => window.glideVoice.work("Checking the screen"));
  assert.equal(await settledWidth("folded"), longWidth);
  checks.push("During the work, the pill shrinks to the step title and Stop, and follows each new title.");
  const barge = await frame.evaluate(() => window.glideVoice.talk());
  await showsPill("0", "1");
  assert.equal(await settledWidth("folded"), longWidth);
  await picture("working-speech.png");
  await frame.evaluate(() => window.glideVoice.hush());
  await wait("transcribe", barge);
  await release("");
  await wait("cancel", barge);
  await showsPill("1", "0");
  await frame.evaluate(() => window.glideVoice.work(""));
  assert.equal(await settledWidth("wave"), waveWidth);
  await showsPill("0", "1");
  await picture("after-work.png");
  checks.push("New speech during the work shows the wave in the small pill. After the work, the short wave returns.");
  await frame.evaluate(() => window.glideVoice.ask("Send the draft to Alex."));
  await frame.getByText("Say “Yes” or “No”", { exact: true }).waitFor();
  await ready();
  assert.equal(await settledWidth("full"), fullWidth);
  await picture("confirmation.png");
  const approval = await speak();
  await wait("transcribe", approval);
  await release("Yes, go ahead.");
  const answered = (await wait("say", approval)).find((event) => event.kind === "say");
  assert.equal(answered?.text, "Yes, go ahead.");
  const approvalId = answered?.id;
  assert.ok(approvalId);
  await frame.evaluate(() => window.glideVoice.work(""));
  await frame.getByText("Say “Yes” or “No”", { exact: true }).waitFor({ state: "detached" });
  checks.push("A confirmation says that the user can answer by voice and keeps the microphone open for the answer.");
  const spokenStop = await speak();
  await wait("transcribe", spokenStop);
  await release("Stop.");
  await wait("stop", spokenStop);
  checks.push("Mute discards the old command and the next spoken Stop works.");
  const entry = frame.getByRole("textbox");
  const stop = frame.getByRole("button", { name: "Stop", exact: true });
  const submit = async (text: string) => {
    await entry.fill(text);
    await entry.press("Enter");
    await frame.waitForFunction((value) => window.glideVoice.submission() === value, text, { timeout: 3000 });
  };
  const respond = (queued: number | null) => frame.evaluate((queued) => window.glideVoice.respond(queued), queued);
  const closing = await speak();
  await wait("start", closing);
  await frame.getByRole("button", { name: "Close Glide", exact: true }).click();
  await wait("close", closing);
  await frame.locator(".screen-assistant").waitFor({ state: "detached" });
  await frame.waitForFunction(() => window.glideVoice.tracks() === 0);
  checks.push("Close stops the microphone before the animation and removes the controls at the end.");
  const starts = ids(events, "start");
  assert.deepEqual(
    starts,
    [...new Set(starts)].sort((a, b) => Number(a) - Number(b)),
  );
  const said: (number | undefined)[] = [firstId, secondId, approvalId];
  assert.deepEqual(ids(events, "say"), said);
  assert.deepEqual(ids(events, "cancel").sort(), starts.filter((id) => !said.includes(id)).sort());
  checks.push("Each remaining ID is cancelled once. No screen data or provider requests are used.");
  await frame.evaluate(() => window.glideVoice.reopen());
  await open.click();
  await ready();
  const interrupted = await frame.evaluate(async () => {
    window.glideVoice.dismiss();
    await new Promise(requestAnimationFrame);
    const tracks = window.glideVoice.tracks();
    const reversing = !!document.querySelector(".screen-assistant[inert]");
    window.glideVoice.reopen();
    return { tracks, reversing };
  });
  assert.equal(interrupted.tracks, 0);
  await open.waitFor();
  assert.equal(await frame.evaluate(() => window.glideVoice.sharing()), false);
  await open.click();
  await ready();
  const ending = await speak();
  await wait("transcribe", ending);
  await release("Close Glide.");
  await wait("close", ending);
  await toolbar.waitFor({ state: "detached" });
  assert.deepEqual(ids(events, "close"), interrupted.reversing ? [1, 3] : [1, 2, 3]);
  checks.push("Reopen during close starts a fresh session. Screen access and the microphone stay off.");
  checks.push("The voice command closes the new session. The earlier close cannot hide it.");
  const quiet = async () => {
    await frame.waitForFunction(() => window.glideVoice.tracks() === 0, undefined, { timeout: 2000 });
  };
  const close = async () => {
    await frame.getByRole("button", { name: "Close Glide", exact: true }).click();
    await quiet();
    await toolbar.waitFor({ state: "detached", timeout: 2000 });
  };
  const untilSharing = async () => {
    await frame.waitForFunction(() => window.glideVoice.sharing(), undefined, { timeout: 3000 });
  };
  const push = frame.getByRole("tab", { name: "Push to talk" });
  const pad = frame.getByRole("button", { name: "Hold to talk" });
  const key = (down: boolean, code = "KeyG") =>
    frame.evaluate(
      ({ down, code }) => {
        const event = new KeyboardEvent(down ? "keydown" : "keyup", {
          code,
          key: code.slice(-1).toLowerCase(),
          bubbles: true,
          cancelable: true,
        });
        return (document.activeElement ?? document.body).dispatchEvent(event);
      },
      { down, code },
    );
  const speakWhileHeld = async () => {
    await ready();
    const offset = await speak();
    await wait("start", offset);
    await frame.waitForFunction(
      (from) => {
        const start = window.glideVoice.events[from];
        return start && performance.now() - start.at > 330;
      },
      offset,
      { timeout: 2000 },
    );
    return offset;
  };
  const hold = async () => {
    assert.equal(await key(true), false);
    return speakWhileHeld();
  };

  await frame.evaluate(() => window.glideVoice.reopen("push", true));
  await untilSharing();
  await pad.waitFor({ timeout: 4000 });
  await quiet();
  assert.equal(await push.getAttribute("aria-selected"), "true");
  assert.equal(await pad.getAttribute("aria-keyshortcuts"), "G");
  assert.equal(await toolbar.locator(".agent-avatar").count(), 0);
  const short = (await read()).length;
  await key(true);
  await key(false);
  await quiet();
  assert.equal(await key(true, "KeyV"), true);
  await key(false, "KeyV");
  await quiet();
  assert.ok(!(await read()).slice(short).some((event) => event.kind === "transcribe"));
  checks.push("Glide starts in push-to-talk mode without an agent. A short press and another key send nothing.");
  await pad.hover();
  await page.mouse.down();
  let pointer: number;
  try {
    pointer = await speakWhileHeld();
    await key(true);
    await key(false);
    assert.equal(await frame.evaluate(() => window.glideVoice.tracks()), 1);
    await page.mouse.move(1, 1);
  } finally {
    await page.mouse.up();
  }
  await quiet();
  await wait("transcribe", pointer);
  await release("Pointer request.");
  const pointerEvents = await wait("say", pointer);
  assert.deepEqual(
    pointerEvents.map((event) => event.kind),
    ["start", "end", "recorded", "transcribe", "say"],
  );
  checks.push("The hold button keeps recording across a shortcut press. Releasing outside it sends one request.");
  const held = await hold();
  assert.deepEqual(
    (await read()).slice(held).map((event) => event.kind),
    ["start"],
  );
  await key(false);
  await quiet();
  const utterance = await wait("transcribe", held);
  assert.deepEqual(
    utterance.map((event) => event.kind),
    ["start", "end", "recorded", "transcribe"],
  );
  const again = await hold();
  await key(false);
  await quiet();
  await release("First key request.");
  await wait("transcribe", again);
  await release("Second key request.");
  await frame.waitForFunction(
    () => window.glideVoice.events.some((event) => event.text === "Second key request."),
    undefined,
    { timeout: 3000 },
  );
  assert.deepEqual(
    (await read())
      .slice(held)
      .filter((event) => event.kind === "say")
      .map((event) => event.text),
    ["First key request.", "Second key request."],
  );
  checks.push(
    "Each release stops the microphone immediately. Two holds send two requests in order during transcription.",
  );
  const cancelled = await hold();
  await frame.evaluate(() => window.dispatchEvent(new Event("blur")));
  await quiet();
  await key(false);
  const dropped = await wait("cancel", cancelled);
  assert.equal(
    dropped.some((event) => event.kind === "transcribe"),
    false,
  );
  checks.push("Loss of focus stops the microphone and discards the held request.");
  const shortcut = (down: boolean) => frame.evaluate((held) => window.glideVoice.hold(held), down);
  const tap = (await read()).length;
  await shortcut(true);
  await shortcut(false);
  await quiet();
  assert.ok(!(await read()).slice(tap).some((event) => event.kind === "transcribe"));
  await picture("push-idle.png");
  await shortcut(true);
  const unheard = await speakWhileHeld();
  await frame.evaluate(() => window.dispatchEvent(new Event("blur")));
  assert.equal(await frame.evaluate(() => window.glideVoice.tracks()), 1);
  await shortcut(false);
  await quiet();
  await wait("transcribe", unheard);
  await release("");
  await toolbar.locator(".screen-assistant-title", { hasText: "No speech was recorded." }).waitFor({ timeout: 3000 });
  assert.equal(await toolbar.getByRole("alert").count(), 0);
  await showsPill("1", "0");
  const note = toolbar.locator(".screen-assistant-status");
  const inRow = (label: Element) => {
    const row = label.parentElement?.getBoundingClientRect();
    const { top, bottom } = label.getBoundingClientRect();
    return !!row && top >= row.top && bottom <= row.bottom && label.scrollWidth === label.clientWidth;
  };
  assert.ok(await note.evaluate(inRow));
  await picture("unheard.png");
  await close();
  await frame.evaluate(() => {
    window.glideVoice.reopen("push", true);
    window.glideVoice.hold(true);
  });
  await untilSharing();
  const opened = await speakWhileHeld();
  await shortcut(false);
  await quiet();
  await wait("transcribe", opened);
  await release("Request from another app.");
  assert.equal((await wait("say", opened)).at(-1)?.text, "Request from another app.");
  checks.push(
    "The held Glide shortcut opens Glide and records until its release, also without focus. A recording without words shows a short note.",
  );
  await close();

  const bubble = frame.locator(".screen-assistant-input");
  const folded = async () => {
    await bubble.waitFor({ state: "hidden", timeout: 4000 });
    await frame.waitForFunction(() => window.innerHeight === 81, undefined, { timeout: 2000 });
  };
  await frame.evaluate(() => window.glideVoice.reopen("open"));
  await ready();
  await settledWidth("wave");
  await mute.hover();
  await settledWidth("controls");
  await picture("open-microphone-hover.png");
  await push.click();
  await quiet();
  assert.equal(await push.getAttribute("aria-selected"), "true");
  assert.match((await frame.evaluate(() => window.glideVoice.saved())) ?? "", /"input":"push"/);
  await frame.getByRole("tab", { name: "Open microphone" }).click();
  await ready();
  assert.match((await frame.evaluate(() => window.glideVoice.saved())) ?? "", /"input":"open"/);
  await frame.locator("body").hover({ position: { x: 2, y: 80 } });
  await settledWidth("wave");
  checks.push("The pointer on the wave shows the two microphone modes. Glide saves the selected mode.");
  assert.equal(await frame.getByRole("button", { name: "Type a request" }).count(), 0);
  assert.equal(await frame.getByRole("button", { name: /screen control$/ }).count(), 0);
  assert.equal(await bubble.isVisible(), false);
  assert.equal(await frame.evaluate(() => window.glideVoice.sharing()), false);
  const privateStart = await speak();
  await wait("transcribe", privateStart);
  await release("Text only.");
  const privateVoice = await wait("say", privateStart);
  assert.deepEqual(besidesRecorded(privateVoice), ["transcribe", "say"]);
  assert.equal(privateVoice.at(-1)?.id, undefined);
  await close();
  checks.push("With screen access off in Settings, speech sends no pointer events or ID.");
  await frame.evaluate(() => window.glideVoice.reopen("open", true));
  await untilSharing();
  await ready();
  checks.push(
    "Glide starts screen access and the microphone from the saved settings. The panel has no screen control button.",
  );
  const talking = await frame.evaluate(() => window.glideVoice.talk());
  await wait("start", talking);
  await frame.waitForFunction(
    (offset) => {
      const start = window.glideVoice.events.slice(offset).find((event) => event.kind === "start");
      return start !== undefined && performance.now() - start.at > 1500;
    },
    talking,
    { timeout: 4000 },
  );
  assert.equal(await bubble.isVisible(), false);
  assert.ok(!(await read()).slice(talking).some((event) => event.kind === "transcribe"));
  await picture("speaking.png");
  await frame.evaluate(() => window.glideVoice.hush());
  await wait("transcribe", talking);
  await release("Draw a red box around Save.");
  const sent = await wait("say", talking);
  assert.deepEqual(
    sent.filter((event) => event.kind === "say").map((event) => event.text),
    ["Draw a red box around Save."],
  );
  assert.equal(sent.filter((event) => event.kind === "transcribe").length, 1);
  await folded();
  await close();
  checks.push("Speech sends one final request. The panel does not show the words or read partial speech.");

  await frame.evaluate(() => window.glideVoice.reopen("type"));
  await entry.waitFor({ timeout: 3000 });
  assert.ok(await entry.evaluate((box) => document.activeElement === box));
  await glideWaitForInputBubble(frame);
  await quiet();
  assert.equal(await key(true), true);
  await key(false);
  assert.equal(await entry.inputValue(), "");
  await submit("Keep my draft.");
  await stop.waitFor({ timeout: 3000 });
  await respond(null);
  await frame.getByRole("alert").waitFor();
  await stop.waitFor({ state: "detached" });
  await glideWaitForInputBubble(frame);
  assert.equal(await entry.inputValue(), "Keep my draft.");
  await submit("Please draw a diagram.");
  await entry.fill("The next request.");
  await respond(0);
  await frame.getByRole("button", { name: "Queue request" }).waitFor();
  assert.equal(await entry.inputValue(), "The next request.");
  await submit("The next request.");
  await respond(SCREEN_ASSISTANT_QUEUE_LIMIT);
  await stop.waitFor();
  const shrank = await frame.locator(".screen-assistant").evaluate(async (panel) => {
    let seen = panel.hasAttribute("data-folded");
    const observer = new MutationObserver(() => {
      seen ||= panel.hasAttribute("data-folded");
    });
    observer.observe(panel, { attributeFilter: ["data-folded"] });
    await new Promise((resolve) => setTimeout(resolve, 500));
    observer.disconnect();
    return seen;
  });
  assert.equal(shrank, false);
  await glideWaitForInputBubble(frame);
  await picture("working-typing.png");
  checks.push("In typing mode, the toolbar keeps its full width during the work.");
  await entry.fill("Do not send this.");
  await entry.press("Escape");
  await stop.waitFor({ state: "detached" });
  assert.equal(await entry.inputValue(), "Do not send this.");
  assert.ok(await entry.evaluate((box) => document.activeElement === box));
  await quiet();
  checks.push("Typing at startup focuses the text field and keeps the microphone off.");
  checks.push("Stop is available before delivery. A rejected request, a queued request and Escape preserve drafts.");
  await entry.press("Escape");
  await toolbar.waitFor({ state: "detached", timeout: 2000 });
  await frame.evaluate(() => window.glideVoice.reopen("type"));
  await entry.waitFor({ timeout: 3000 });
  assert.equal(await entry.inputValue(), "");
  checks.push("Escape closes Glide when it is idle. The next session starts with an empty text field.");
  await open.click();
  await ready();
  await folded();
  const spoken = await speak();
  await wait("transcribe", spoken);
  await release("Spoken after typing.");
  await wait("say", spoken);
  await folded();
  await mute.click();
  await push.click();
  await quiet();
  await close();
  checks.push("The microphone button changes from typing to voice. Mute then shows the choice of push to talk.");
  await frame.evaluate(() => {
    window.glideVoice.checkSlowly();
    window.glideVoice.reopen("open");
  });
  await ready();
  const beforeCheck = await speak();
  await wait("transcribe", beforeCheck);
  await release("Spoken during the model check.");
  await wait("say", beforeCheck);
  checks.push("Glide listens and sends speech while the check of the speech model is not complete.");
  await frame.evaluate(() => window.glideVoice.endCheck("error"));
  await quiet();
  await close();
  await frame.evaluate(() => window.glideVoice.reopen("open"));
  await ready();
  await close();
  checks.push("A failed check turns off the microphone. The next session listens again.");
  assert.equal(await frame.evaluate(() => window.glideVoice.blocked()), 0);
  assert.deepEqual(failures, []);
  passed = true;
} finally {
  const frame = page.frame({ name: surface.name });
  if (frame) {
    events = await frame.evaluate(() => window.glideVoice?.events ?? []);
    await frame.evaluate(() => window.glideVoice?.dispose());
  }
  await removeTestFrame(page, surface);
  await client.close();
  const path = writeReport(name, { passed, checks, events, failures });
  process.stdout.write(`${JSON.stringify({ passed, checks: checks.length, path })}\n`);
}
