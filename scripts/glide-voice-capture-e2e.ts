import assert from "node:assert/strict";
import { connectChannelE2e, writeReport } from "./channel-e2e-support";
import { openTestFrame, removeTestFrame, speechFile } from "./glide-panel-e2e-support";

const RATE = 16_000;
const HEADER_BYTES = 44;
const FLOOR = 0.00012;
const GAP_SECONDS = 2.2;
const name = "glide-voice-capture";

interface Clip {
  label: string;
  samples: Float32Array;
  words: string[];
  speechEnd: number;
}

interface Heard {
  kind: "start" | "end" | "cancel" | "say";
  at: number;
  id: number;
  text?: string;
}

let seed = 7;
function random(): number {
  seed = (seed * 16_807) % 2_147_483_647;
  return (seed / 2_147_483_647) * 2 - 1;
}

function speech(text: string, voice: string, peak = 0.4): Float32Array {
  const bytes = speechFile(text, { voice });
  const data = bytes.indexOf("data");
  const start = data < 0 ? HEADER_BYTES : data + 8;
  const samples = new Float32Array((bytes.length - start) >> 1);
  for (let index = 0; index < samples.length; index++) samples[index] = bytes.readInt16LE(start + index * 2) / 32_768;
  const loudest = samples.reduce((most, sample) => Math.max(most, Math.abs(sample)), 0);
  const audible = (sample: number) => Math.abs(sample) > loudest * 0.02;
  return samples
    .subarray(samples.findIndex(audible), samples.findLastIndex(audible) + 1)
    .map((sample) => (sample / loudest) * peak);
}

const silence = (seconds: number) => new Float32Array(Math.round(seconds * RATE));

function joined(...parts: Float32Array[]): Float32Array {
  const samples = new Float32Array(parts.reduce((sum, part) => sum + part.length, 0));
  let offset = 0;
  for (const part of parts) {
    samples.set(part, offset);
    offset += part.length;
  }
  return samples;
}

function typing(seconds: number, peak: number): Float32Array {
  const samples = silence(seconds);
  for (let at = 0; at < samples.length; at += Math.round(RATE * (0.13 + random() * 0.05)))
    for (let index = 0; index < RATE * 0.05 && at + index < samples.length; index++)
      samples[at + index] = random() * peak * Math.exp(-index / (RATE * 0.012));
  return samples;
}

function rustle(seconds: number, peak: number): Float32Array {
  const samples = silence(seconds);
  let low = 0;
  return samples.map((_, index) => {
    low += (random() - low) * 0.35;
    return low * peak * Math.sin((Math.PI * index) / samples.length);
  });
}

function mix(first: Float32Array, second: Float32Array): Float32Array {
  return first.map((sample, index) => sample + (second[index] ?? 0));
}

function noiseClip(label: string, samples: Float32Array): Clip {
  return { label, samples, words: [], speechEnd: 0 };
}

function speechClip(label: string, samples: Float32Array, words: string[], after?: Float32Array): Clip {
  return { label, samples: after ? joined(samples, after) : samples, words, speechEnd: samples.length / RATE };
}

const KNOWN_LIMIT = "whisper";
const longNoise = rustle(9, 0.02);
const clips: Clip[] = [
  speechClip("clear request", speech("Open the settings page and turn on dark mode.", "Samantha"), [
    "settings",
    "dark",
  ]),
  noiseClip("typing", typing(3, 0.12)),
  noiseClip("rustle", rustle(1.2, 0.03)),
  speechClip(
    "pause in a request",
    joined(speech("Can you draw a red circle", "Daniel"), silence(0.55), speech("around the second button?", "Daniel")),
    ["circle", "button"],
  ),
  speechClip("one word", speech("Yes.", "Samantha"), ["yes"]),
  noiseClip("knocks", joined(typing(0.2, 0.3), silence(0.2), typing(0.3, 0.3))),
  speechClip("quiet voice", speech("What does this error message mean?", "Karen", 0.05), ["error", "message"]),
  speechClip(KNOWN_LIMIT, speech("Close this window and open my calendar.", "Whisper", 0.08), [
    "window",
    "open",
    "calendar",
  ]),
  speechClip(
    "typing after a request",
    speech("Go to the next tab.", "Samantha"),
    ["next", "tab"],
    joined(silence(0.15), typing(3.5, 0.12)),
  ),
  speechClip(
    "noise around a request",
    mix(speech("Please search for cheap flights to Rome.", "Daniel"), longNoise),
    ["flights", "rome"],
    longNoise.subarray(0, RATE * 2),
  ),
  speechClip(
    "television after a request",
    speech("Show me the weather for tomorrow.", "Samantha"),
    ["weather", "tomorrow"],
    speech("Welcome back to the evening news. The city council met today to discuss the new bridge.", "Daniel", 0.003),
  ),
];

const placed: (Clip & { from: number; to: number; endsAt: number })[] = [];
const parts: Float32Array[] = [silence(1.2)];
let seconds = 1.2;
for (const clip of clips) {
  const length = clip.samples.length / RATE;
  placed.push({ ...clip, from: seconds, to: seconds + length + GAP_SECONDS, endsAt: seconds + clip.speechEnd });
  parts.push(clip.samples, silence(GAP_SECONDS));
  seconds += length + GAP_SECONDS;
}
const track = joined(...parts).map((sample) => sample + random() * FLOOR);
const pcm = Buffer.alloc(track.length * 2);
track.forEach((sample, index) => {
  pcm.writeInt16LE(Math.round(Math.max(-1, Math.min(1, sample)) * 32_767), index * 2);
});

const client = await connectChannelE2e(name);
const { page } = client;
const surface = { name: "glide-capture-test", url: new URL("/glide-capture-test", page.url()).href };
try {
  const frame = await openTestFrame(page, { ...surface, width: 2, height: 2 });
  const settings = await frame.evaluate(() => window.parent.openbot.voice.getSpeechSettings());
  const heard = await frame.evaluate(
    async ({ encoded, rate, seconds }) => {
      const api = window.parent.openbot;
      window.openbot = api;
      const model = await api.voice.prepareModel();
      if (model.phase !== "ready") throw new Error("The dictation model is not ready.");
      const bytes = Uint8Array.from(atob(encoded), (character) => character.charCodeAt(0));
      const input = new Int16Array(bytes.buffer);
      const audio = new AudioContext({ sampleRate: rate });
      const buffer = audio.createBuffer(1, input.length, rate);
      buffer.copyToChannel(
        Float32Array.from(input, (sample) => sample / 32_768),
        0,
      );
      const source = audio.createBufferSource();
      source.buffer = buffer;
      const output = audio.createMediaStreamDestination();
      source.connect(output);
      const opened = Promise.withResolvers<void>();
      navigator.mediaDevices.getUserMedia = async () => {
        await audio.resume();
        opened.resolve();
        return output.stream;
      };
      const events: Heard[] = [];
      let startedAt = 0;
      const stamp = (event: Omit<Heard, "at">) => {
        events.push({ ...event, at: (performance.now() - startedAt) / 1_000 });
      };
      const entry = "/src/features/conversation/stores/voice-conversation-store.ts";
      const { createVoiceConversation } = await import(entry);
      const voice = createVoiceConversation({
        serverId: "local",
        voice: api.voice,
        serverOnline: () => true,
        quick: true,
        screenUtterance: (kind: Heard["kind"], id: number) => stamp({ kind, id }),
        screenCommand: async (text: string, id: number) => {
          stamp({ kind: "say", id, text });
          return true;
        },
      });
      voice.toggleMute();
      await opened.promise;
      await new Promise((done) => setTimeout(done, 300));
      startedAt = performance.now();
      source.start();
      await new Promise((done) => setTimeout(done, seconds * 1_000 + 1_500));
      voice.dispose();
      await audio.close();
      return events;
    },
    { encoded: pcm.toString("base64"), rate: RATE, seconds },
  );
  const results = placed.map(({ label, words, from, to, endsAt }) => {
    const starts = heard.filter(({ kind, at }) => kind === "start" && at >= from && at < to);
    const ids = new Set(starts.map(({ id }) => id));
    const said = heard.filter(({ kind, id }) => kind === "say" && ids.has(id));
    const text = said.map((event) => event.text).join(" | ");
    const last = said.at(-1);
    return {
      label,
      falseStarts: starts.length - said.length,
      requests: said.length,
      waitMs: words.length && last ? Math.round((last.at - endsAt) * 1_000) : null,
      understood: words.every((word) => text.toLowerCase().includes(word)),
      text,
    };
  });
  const spoken = results.filter(({ label }, index) => placed[index]?.words.length && label !== KNOWN_LIMIT);
  const waits = spoken.flatMap(({ waitMs }) => (waitMs === null ? [] : [waitMs])).sort((a, b) => a - b);
  const report = {
    smartTurn: settings.smartTurn,
    turnPauseMs: settings.turnPauseMs,
    falseStarts: results.reduce((sum, result) => sum + result.falseStarts, 0),
    noiseRequests: results
      .filter((_, index) => !placed[index]?.words.length)
      .reduce((sum, result) => sum + result.requests, 0),
    splitRequests: spoken.filter(({ requests }) => requests > 1).length,
    understood: `${spoken.filter(({ understood }) => understood).length}/${spoken.length}`,
    medianWaitMs: waits[Math.floor(waits.length / 2)] ?? null,
    longestWaitMs: waits.at(-1) ?? null,
    whisperUnderstood: results.some(({ label, understood }) => label === KNOWN_LIMIT && understood),
    results,
  };
  process.stdout.write(`${results.map((result) => JSON.stringify(result)).join("\n")}\n`);
  process.stdout.write(`${JSON.stringify({ ...report, results: undefined })}\nWrote ${writeReport(name, report)}\n`);
  if (!process.argv.includes("--measure")) {
    assert.equal(report.falseStarts, 0, "Noise started a recording.");
    assert.equal(report.noiseRequests, 0, "Noise became a request.");
    assert.equal(report.understood, `${spoken.length}/${spoken.length}`, "A request was not understood.");
    assert.ok((report.longestWaitMs ?? Number.POSITIVE_INFINITY) < 2_500, "A request waited too long.");
  }
} finally {
  await removeTestFrame(page, surface).catch(() => {});
  await client.close();
}
process.exit(0);
