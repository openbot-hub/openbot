import { VOICE_AUDIO_LIMITS } from "@openbot/contracts/ipc";
import { NO_SPACE_SCRIPT } from "./utils";

const LIVE_SEGMENT_SAMPLES = 20 * VOICE_AUDIO_LIMITS.sampleRate;
const LIVE_SPLIT_SEARCH_SAMPLES = 5 * VOICE_AUDIO_LIMITS.sampleRate;
const SPLIT_WINDOW_SAMPLES = VOICE_AUDIO_LIMITS.sampleRate / 50;
const CHANGEABLE_LIVE_WORDS = 2;

export function liveSegmentEnd(samples: Float32Array, start: number): number | null {
  const limit = start + LIVE_SEGMENT_SAMPLES;
  if (samples.length <= limit) return null;
  let end = limit;
  let quietest = Number.POSITIVE_INFINITY;
  for (
    let windowStart = limit - SPLIT_WINDOW_SAMPLES;
    windowStart >= limit - LIVE_SPLIT_SEARCH_SAMPLES;
    windowStart -= SPLIT_WINDOW_SAMPLES
  ) {
    let energy = 0;
    for (let index = windowStart; index < windowStart + SPLIT_WINDOW_SAMPLES; index += 1)
      energy += (samples[index] ?? 0) ** 2;
    if (energy < quietest) {
      quietest = energy;
      end = windowStart + SPLIT_WINDOW_SAMPLES / 2;
    }
  }
  return end;
}

export function joinTranscriptText(left: string, right: string): string {
  if (!left || !right) return left || right;
  const noSpace = NO_SPACE_SCRIPT.test(left.at(-1) ?? "") && NO_SPACE_SCRIPT.test(right[0] ?? "");
  return noSpace ? `${left}${right}` : `${left} ${right}`;
}

export function steadyLiveText(shown: string, previous: string, next: string): string {
  const shownWords = spokenWords(shown);
  const nextWords = spokenWords(next);
  const heardBefore = new Map(matchingWords(nextWords, spokenWords(previous)));
  const givenTwice = (from: number, to: number) => {
    const first = Math.max(0, from - 1);
    const start = heardBefore.get(first);
    if (start === undefined || (from === 0 && start !== 0)) return false;
    for (let index = first; index <= Math.min(to, nextWords.length - 1); index += 1)
      if (heardBefore.get(index) !== start + index - first) return false;
    return true;
  };
  const steady: string[] = [];
  let shownAt = 0;
  let nextAt = 0;
  for (const [shownIndex, nextIndex] of [
    ...matchingWords(shownWords, nextWords),
    [shownWords.length, nextWords.length] as const,
  ]) {
    const changeable = shownIndex === shownWords.length || shownAt >= shownWords.length - CHANGEABLE_LIVE_WORDS;
    steady.push(
      ...(changeable || givenTwice(nextAt, nextIndex)
        ? nextWords.slice(nextAt, nextIndex)
        : shownWords.slice(shownAt, shownIndex)),
      ...nextWords.slice(nextIndex, nextIndex + 1),
    );
    shownAt = shownIndex + 1;
    nextAt = nextIndex + 1;
  }
  return steady.join(" ");
}

function spokenWords(text: string): string[] {
  return text.split(/\s+/u).filter(Boolean);
}

function comparableWord(word: string): string {
  return word.toLowerCase().replace(/[\p{P}\p{S}]/gu, "") || word;
}

function matchingWords(left: readonly string[], right: readonly string[]): [left: number, right: number][] {
  const a = left.map(comparableWord);
  const b = right.map(comparableWord);
  const matches: [number, number][] = [];
  let start = 0;
  while (start < a.length && start < b.length && a[start] === b[start]) {
    matches.push([start, start]);
    start += 1;
  }
  const width = b.length + 1;
  const lengths = new Uint16Array((a.length + 1) * width);
  const at = (row: number, column: number) => lengths[row * width + column] ?? 0;
  for (let row = a.length - 1; row >= start; row -= 1)
    for (let column = b.length - 1; column >= start; column -= 1)
      lengths[row * width + column] =
        a[row] === b[column] ? at(row + 1, column + 1) + 1 : Math.max(at(row + 1, column), at(row, column + 1));
  let row = start;
  let column = start;
  while (row < a.length && column < b.length) {
    if (a[row] === b[column]) {
      matches.push([row, column]);
      row += 1;
      column += 1;
    } else if (at(row + 1, column) >= at(row, column + 1)) row += 1;
    else column += 1;
  }
  return matches;
}
