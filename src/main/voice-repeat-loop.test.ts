import { describe, expect, it } from "vitest";
import { hasTextRepeatLoop, isDecodedRepeatLoop } from "./voice-repeat-loop";

const SAMPLE_RATE = 16_000;

describe("voice repeat loop detection", () => {
  it("flags repeated multi-word phrase loops from non-Whisper engines", () => {
    const cohereCityLoop = Array.from({ length: 12 }, () => "the city of").join(" ");
    const coherePrefixLoop =
      "The other one is a little bit more than a little bit more than a little bit more than a little bit more than a little";
    const cohereTailLoop =
      "It is not the only one. It is not the only one. It is not the only one. It is not the only one. It";
    const portugueseClosingThenLoop =
      "E foi assim que terminamos o projeto. O dia de hoje o dia de hoje o dia de hoje o dia de hoje o dia de";

    expect(isDecodedRepeatLoop("cohere-transcribe", { text: cohereCityLoop, tokens: 36 }, 6 * SAMPLE_RATE)).toBe(true);
    expect(isDecodedRepeatLoop("cohere-transcribe", { text: coherePrefixLoop, tokens: 26 }, 6 * SAMPLE_RATE)).toBe(
      true,
    );
    expect(isDecodedRepeatLoop("cohere-transcribe", { text: cohereTailLoop, tokens: 25 }, 6 * SAMPLE_RATE)).toBe(true);
    expect(isDecodedRepeatLoop("qwen3-asr", { text: portugueseClosingThenLoop, tokens: 27 }, 6 * SAMPLE_RATE)).toBe(
      true,
    );
    expect(hasTextRepeatLoop(cohereTailLoop)).toBe(true);
  });

  it("flags single-letter runs across all local engines", () => {
    expect(isDecodedRepeatLoop("whisper", { text: "ეეეეეეეეეე", tokens: 10 }, 6 * SAMPLE_RATE)).toBe(true);
    expect(
      isDecodedRepeatLoop("cohere-transcribe", { text: "ეიიიიიიიიიიიიიიიიიიიიი", tokens: 22 }, 6 * SAMPLE_RATE),
    ).toBe(true);
    expect(isDecodedRepeatLoop("nemo-transducer", { text: "වවවවවවවවවවවව", tokens: 12 }, 6 * SAMPLE_RATE)).toBe(true);
  });

  it("flags extreme single-word loops and unspaced script loops", () => {
    const repeatedWord = Array.from({ length: 15 }, () => "não").join(" ");
    const unspacedLoop = "这个城市".repeat(5);

    expect(hasTextRepeatLoop(repeatedWord)).toBe(true);
    expect(hasTextRepeatLoop(unspacedLoop)).toBe(true);
  });

  it("keeps the Whisper token-limit and compression-ratio check", () => {
    const repeatedYes = "Yes, yes, yes, yes, yes, yes, yes, yes, yes, yes.";
    expect(hasTextRepeatLoop(repeatedYes)).toBe(false);
    expect(isDecodedRepeatLoop("whisper", { text: repeatedYes, tokens: 90 }, 6 * SAMPLE_RATE)).toBe(true);
    expect(isDecodedRepeatLoop("whisper", { text: repeatedYes, tokens: 20 }, 6 * SAMPLE_RATE)).toBe(false);
    expect(isDecodedRepeatLoop("cohere-transcribe", { text: repeatedYes, tokens: 90 }, 6 * SAMPLE_RATE)).toBe(false);
  });

  it("keeps normal speech and short natural repetitions", () => {
    for (const speech of [
      "Muito influenciadas pela cultura bizantina na região leste.",
      "Yes, yes, yes, yes, yes, yes, yes, yes, yes, yes.",
      "Nooooooooo!",
      "Hmmmmmmm.",
      "Muito obrigado, muito obrigado, muito obrigado!",
      "Wait a second, wait a second.",
      "Come on, come on, come on!",
      "A reforma tributária muda o IBS. Depois a reforma tributária muda a CBS. Também a reforma tributária muda o IS.",
      "Beleza.",
      "Sim.",
      "今天天气很好，我们去公园散步吧。",
    ]) {
      expect(hasTextRepeatLoop(speech)).toBe(false);
      expect(isDecodedRepeatLoop("cohere-transcribe", { text: speech, tokens: 20 }, 6 * SAMPLE_RATE)).toBe(false);
    }
  });
});
