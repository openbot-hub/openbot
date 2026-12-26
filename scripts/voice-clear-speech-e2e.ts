import assert from "node:assert/strict";
import { fork } from "node:child_process";
import { existsSync } from "node:fs";
import { mkdir, mkdtemp, readdir, readFile, rm, writeFile } from "node:fs/promises";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { VOICE_AUDIO_LIMITS } from "@openbot/contracts/ipc";
import { WHISPER_TURBO_MODEL_DIRECTORY } from "@openbot/contracts/speech-models";
import { encodeVoiceServerWav } from "@openbot/contracts/voice-server";
import { createOpenBotLogger } from "@openbot/logging";
import { Effect } from "effect";
import { z } from "zod";
import { VoiceApiKeyStore } from "../src/main/voice-api-key-store";
import { openScribeSocket } from "../src/main/voice-cloud-stream";
import { VOICE_RUNTIME_ADDON, VOICE_SPEECH_DETECTOR } from "../src/main/voice-model-service";
import { VoicePreferenceStore } from "../src/main/voice-preference-store";
import type { VoiceTranscriptionHostProcess } from "../src/main/voice-transcription-protocol";
import { VoiceTranscriptionService } from "../src/main/voice-transcription-service";

const RESOURCES_ROOT = resolve(".openbot-build/voice");
const OUTPUT = resolve(".openbot-build/voice-clear-speech");
const RECORDINGS = join(OUTPUT, "recordings");
const HOST = resolve("src/main/voice-transcription-host.ts");
const PCM_FROM_JSON = `data:text/javascript,process.prependListener("message",(m)=>{if(m&&typeof m==="object"&&Array.isArray(m.pcm))m.pcm=Uint8Array.from(m.pcm)});`;
const WORDS_ARCHIVE = "http://download.tensorflow.org/data/speech_commands_test_set_v0.02.tar.gz";
const WORDS = ["yes", "no", "stop", "go"];
const SILENCE = "_silence_";
const RECORDINGS_PER_WORD = 40;
const BODY_SOUNDS =
  "https://datasets-server.huggingface.co/filter?dataset=CLAPv2/Nonspeech7k&config=default&split=train";
const BODY_SOUND_CLASSES = ["breath", "cough", "sneeze", "yawn", "laugh"];
const RECORDINGS_PER_BODY_SOUND = 20;
const SAMPLE_RATE = VOICE_AUDIO_LIMITS.sampleRate;
const TAR_BLOCK = 512;
const QUIET_GAIN = 0.1;
const MINIMUM_CLEAR_WORDS = 0.93;
const MAXIMUM_CLEAR_BODY_SOUNDS = 0.4;
const NO_HOST_ROOT = "no-voice-runtime";

const logger = createOpenBotLogger("voice-clear-speech-e2e");
const electron = z.string().parse(createRequire(import.meta.url)("electron"));
const transcribes = process.argv.includes("--transcribe");

const bodySoundPage = z.object({
  rows: z.array(z.object({ row: z.object({ audio: z.array(z.object({ src: z.string() })).min(1) }) })),
});

let hostStarts = 0;

function spawnHost(): VoiceTranscriptionHostProcess {
  hostStarts += 1;
  const child = fork(HOST, [], {
    execPath: electron,
    execArgv: ["--import", PCM_FROM_JSON],
    env: { ...process.env, ELECTRON_RUN_AS_NODE: "1" },
    serialization: "json",
    stdio: "inherit",
  });
  const response = z.union([
    z.object({ id: z.number(), speech: z.boolean() }),
    z.object({ id: z.number(), text: z.string() }),
    z.object({
      id: z.number(),
      error: z.enum(["runtime-unavailable", "model-load-failed", "inference-failed", "not-understood"]),
    }),
  ]);
  return {
    send: (request) => child.send({ ...request, pcm: Array.from(request.pcm) }),
    onResponse: (listener) => {
      child.on("message", (message: unknown) => listener(response.parse(message)));
    },
    onExit: (listener) => {
      child.once("exit", () => listener());
    },
    kill: () => {
      child.kill();
    },
  };
}

async function downloadWords(): Promise<void> {
  const response = await fetch(WORDS_ARCHIVE);
  if (!response.ok || !response.body) throw new Error(`Unable to download the words (${response.status}).`);
  const kept = new Map([...WORDS, SILENCE].map((word) => [word, 0]));
  let pending = Buffer.alloc(0);
  for await (const chunk of response.body.pipeThrough(new DecompressionStream("gzip"))) {
    pending = Buffer.concat([pending, chunk]);
    let offset = 0;
    while (offset + TAR_BLOCK <= pending.length) {
      const name = pending.toString("utf8", offset, offset + 100).replace(/\0.*$/su, "");
      const size = Number.parseInt(pending.toString("ascii", offset + 124, offset + 136), 8) || 0;
      const end = offset + TAR_BLOCK + Math.ceil(size / TAR_BLOCK) * TAR_BLOCK;
      if (end > pending.length) break;
      const word = name.split("/").at(-2) ?? "";
      const count = kept.get(word);
      if (count !== undefined && count < RECORDINGS_PER_WORD && name.endsWith(".wav")) {
        const file = `${word === SILENCE ? "silence" : `word-${word}`}-${count}.wav`;
        await writeFile(join(RECORDINGS, file), pending.subarray(offset + TAR_BLOCK, offset + TAR_BLOCK + size));
        kept.set(word, count + 1);
      }
      offset = end;
    }
    pending = pending.subarray(offset);
    if ([...kept.values()].every((count) => count === RECORDINGS_PER_WORD)) return;
  }
  throw new Error("The words archive has too few recordings.");
}

async function downloadBodySounds(name: string): Promise<void> {
  const where = encodeURIComponent(`"classname"='${name}'`);
  const page = await fetch(`${BODY_SOUNDS}&where=${where}&length=${RECORDINGS_PER_BODY_SOUND}`);
  if (!page.ok) throw new Error(`Unable to list the ${name} recordings (${page.status}).`);
  const { rows } = bodySoundPage.parse(await page.json());
  await Promise.all(
    rows.map(async ({ row }, index) => {
      const recording = await fetch(row.audio[0]?.src ?? "");
      if (!recording.ok) throw new Error(`Unable to download a ${name} recording (${recording.status}).`);
      await writeFile(join(RECORDINGS, `body-${name}-${index}.wav`), Buffer.from(await recording.arrayBuffer()));
    }),
  );
}

async function downloadRecordings(): Promise<void> {
  const complete = join(RECORDINGS, "complete");
  if (existsSync(complete)) return;
  await mkdir(RECORDINGS, { recursive: true });
  await Promise.all([downloadWords(), ...BODY_SOUND_CLASSES.map(downloadBodySounds)]);
  await writeFile(complete, "");
}

function samplesOf(file: Buffer): Float32Array {
  let offset = 12;
  let rate: number = SAMPLE_RATE;
  let channels = 1;
  while (offset + 8 <= file.byteLength) {
    const id = file.toString("ascii", offset, offset + 4);
    const size = file.readUInt32LE(offset + 4);
    const start = offset + 8;
    if (id === "fmt ") {
      assert.equal(file.readUInt16LE(start + 14), 16, "A recording is not 16-bit PCM.");
      channels = file.readUInt16LE(start + 2);
      rate = file.readUInt32LE(start + 4);
    }
    if (id === "data") {
      const frames = Math.floor(Math.min(size, file.byteLength - start) / (2 * channels));
      const at = (index: number) => (index < frames ? file.readInt16LE(start + index * 2 * channels) / 32_768 : 0);
      const step = rate / SAMPLE_RATE;
      return Float32Array.from({ length: Math.floor(frames / step) }, (_, index) => {
        const position = index * step;
        const before = Math.floor(position);
        return at(before) + (at(before + 1) - at(before)) * (position - before);
      });
    }
    offset = start + size + (size % 2);
  }
  throw new Error("A recording has no data.");
}

function voiceWav(samples: Float32Array, gain = 1): Uint8Array {
  const pcm = new Int16Array(samples.length + SAMPLE_RATE);
  samples.forEach((sample, index) => {
    pcm[index + SAMPLE_RATE / 2] = Math.round(Math.max(-1, Math.min(1, sample * gain)) * 32_767);
  });
  return encodeVoiceServerWav(new Uint8Array(pcm.buffer), SAMPLE_RATE);
}

function createVoice(resourcesRoot: string, temporary: string): VoiceTranscriptionService {
  const cipher = { canPersist: () => false, encrypt: () => Buffer.alloc(0), decrypt: () => "" };
  const unused = join(temporary, "unused-model");
  return new VoiceTranscriptionService({
    resourcesRoot,
    modelDirectories: {
      "parakeet-tdt-0.6b-v3": unused,
      "parakeet-unified-en-0.6b": unused,
      "bark-3.0-plus": unused,
      "whisper-turbo": join(RESOURCES_ROOT, WHISPER_TURBO_MODEL_DIRECTORY),
      "cohere-transcribe-03-2026": unused,
      "parakeet-ultra": unused,
      "qwen3-asr-0.6b": unused,
      "sense-voice-small": unused,
      "zipformer-thai": unused,
      "lomasub-open": unused,
    },
    preferences: new VoicePreferenceStore(join(temporary, "voice-preference.json")),
    apiKeys: {
      elevenlabs: new VoiceApiKeyStore({ path: join(temporary, "elevenlabs.json"), cipher }),
      groq: new VoiceApiKeyStore({ path: join(temporary, "groq.json"), cipher }),
    },
    spawnHost,
    openStreamSocket: openScribeSocket,
  });
}

interface Count {
  total: number;
  clear: number;
  defaultCheck: number;
}

async function main(): Promise<void> {
  for (const file of [VOICE_RUNTIME_ADDON, VOICE_SPEECH_DETECTOR])
    assert.ok(existsSync(join(RESOURCES_ROOT, "runtime", file)), "Run `bun run voice:prepare-runtime` first.");
  await downloadRecordings();
  const temporary = await mkdtemp(join(tmpdir(), "openbot-clear-speech-"));
  const voice = createVoice(RESOURCES_ROOT, temporary);
  const withoutRuntime = createVoice(join(temporary, NO_HOST_ROOT), temporary);
  const counts: Record<string, Count> = {};
  const checks: Array<{ name: string; passed: boolean; detail: unknown }> = [];
  const check = (name: string, passed: boolean, detail: unknown) => {
    checks.push({ name, passed, detail });
    logger.info(`${passed ? "Passed" : "Failed"}: ${name}.`, detail);
  };
  const measure = async (groups: readonly string[], wav: Uint8Array) => {
    const clear = Number(await Effect.runPromise(voice.hasClearSpeech(wav)));
    const defaultCheck = Number(await Effect.runPromise(voice.hasSpeech(wav.slice(44))));
    for (const group of groups) {
      const count = counts[group] ?? { total: 0, clear: 0, defaultCheck: 0 };
      counts[group] = {
        total: count.total + 1,
        clear: count.clear + clear,
        defaultCheck: count.defaultCheck + defaultCheck,
      };
    }
  };
  const share = (group: string) => (counts[group]?.clear ?? 0) / (counts[group]?.total ?? 1);
  try {
    const files = (await readdir(RECORDINGS)).filter((file) => file.endsWith(".wav")).sort();
    for (const file of files) {
      const samples = samplesOf(await readFile(join(RECORDINGS, file)));
      const [group = "", name = ""] = file.replace(".wav", "").split("-");
      await measure(group === "silence" ? [group] : [group, `${group}: ${name}`], voiceWav(samples));
      if (group === "word") await measure(["quiet word"], voiceWav(samples, QUIET_GAIN));
    }
    check("a short answer is clear speech", share("word") >= MINIMUM_CLEAR_WORDS, counts.word);
    check("a quiet short answer is clear speech", share("quiet word") >= MINIMUM_CLEAR_WORDS, counts["quiet word"]);
    check("room noise is not clear speech", share("silence") === 0, counts.silence);
    check("most body sounds are not clear speech", share("body") <= MAXIMUM_CLEAR_BODY_SOUNDS, counts.body);
    const speech = voiceWav(samplesOf(await readFile(join(RECORDINGS, "word-yes-0.wav"))));
    check("one host answers all checks", hostStarts === 1, { hostStarts });
    const silence = voiceWav(new Float32Array(SAMPLE_RATE));
    const withoutCheck = await Effect.runPromise(withoutRuntime.hasClearSpeech(silence));
    check("a recording counts as speech when the detector is missing", withoutCheck, { withoutCheck });
    if (transcribes) {
      await Effect.runPromise(
        voice.setSettings({ modelId: "whisper-turbo", language: "en", preferredLanguages: null }),
      );
      const { text } = await Effect.runPromise(voice.transcribe(speech));
      check("a transcription after a check keeps the same host", hostStarts === 1 && /yes/iu.test(text), {
        hostStarts,
        text,
      });
    }
  } finally {
    await Effect.runPromise(voice.shutdown());
    await Effect.runPromise(withoutRuntime.shutdown());
    await rm(temporary, { recursive: true, force: true });
  }
  const ok = checks.every(({ passed }) => passed);
  await writeFile(
    join(OUTPUT, "report.json"),
    `${JSON.stringify({ ok, at: new Date().toISOString(), counts, checks }, null, 2)}\n`,
  );
  logger.info(`Report: ${join(OUTPUT, "report.json")}`);
  if (!ok) throw new Error("The clear-speech check failed.");
}

await main();
