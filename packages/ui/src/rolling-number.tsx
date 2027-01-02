import { createMemo, For, Show } from "solid-js";
import { digitRuns } from "./digit-runs";
import "./styles/rolling-number.css";

const ROLL_LIMIT = 40;
const RUN_SPAN = 1000;
const UNIT_PLACE = 500;
const GROUP_SIZE = 3;
const DIGIT_ZEROS = [0x30, 0x660, 0x6f0];
const NUMBER_PART = /\p{Nd}|\P{Nd}+/gu;
const DIRECTION_MARK = /[\u061c\u200e\u200f]/u;

type Slot = Readonly<{ place: number; text: string; digit: number | null; shown: boolean }>;

type Roll = Readonly<{ slots: readonly Slot[]; rolling: boolean }>;

function digitZero(character: string): number | undefined {
  const code = character.codePointAt(0) ?? 0;
  return DIGIT_ZEROS.find((zero) => code >= zero && code < zero + 10);
}

function digitColumn(zero: number): string {
  return Array.from({ length: 10 }, (_, digit) => String.fromCodePoint(zero + digit)).join("\n");
}

function numberSlots(text: string, start: number): Slot[] | null {
  const parts = text.match(NUMBER_PART) ?? [];
  const lastSeparator = parts.findLastIndex((part) => digitZero(part) === undefined);
  const decimals = lastSeparator < 0 ? 0 : parts.length - 1 - lastSeparator;
  const hasDecimals = decimals > 0 && decimals !== GROUP_SIZE;
  const wholeEnd = hasDecimals ? lastSeparator : parts.length;
  let wholeLeft = parts.slice(0, wholeEnd).filter((part) => digitZero(part) !== undefined).length;
  const slots: Slot[] = [];
  for (const [index, part] of parts.entries()) {
    const zero = digitZero(part);
    if (zero === undefined) {
      if (/\p{Nd}/u.test(part)) return null;
      slots.push({ place: start - wholeLeft * 2 + 1, text: part, digit: null, shown: true });
      continue;
    }
    if (index < wholeEnd) wholeLeft -= 1;
    const place = index < wholeEnd ? start - wholeLeft * 2 : start + index - lastSeparator + 1;
    slots.push({ place, text: digitColumn(zero), digit: (part.codePointAt(0) ?? zero) - zero, shown: true });
  }
  return slots;
}

function textSlots(text: string): Slot[] | null {
  if (text.length > ROLL_LIMIT || DIRECTION_MARK.test(text)) return null;
  const { runs, rightToLeft } = digitRuns(text);
  if (rightToLeft || !runs.some((run) => run.number)) return null;
  const slots: Slot[] = [];
  let numbers = 0;
  for (const run of runs) {
    if (!run.number) {
      slots.push({ place: numbers * RUN_SPAN, text: run.text, digit: null, shown: true });
      continue;
    }
    const digits = numberSlots(run.text, numbers * RUN_SPAN + UNIT_PLACE);
    if (!digits) return null;
    slots.push(...digits);
    numbers += 1;
  }
  return slots;
}

function keepPlaces(previous: readonly Slot[], next: readonly Slot[]): Slot[] {
  const places = new Set(next.map((slot) => slot.place));
  const closing = previous
    .filter((slot) => !places.has(slot.place))
    .map((slot) => ({ ...slot, digit: slot.digit === null ? null : 0, shown: false }));
  return [...next, ...closing].sort((left, right) => left.place - right.place);
}

export function RollingNumber(props: { value: string; still?: boolean | undefined }) {
  const roll = createMemo((previous: Roll | null | undefined): Roll | null => {
    const slots = textSlots(props.value);
    if (!slots) return null;
    if (!previous || props.still === true) return { slots, rolling: false };
    return { slots: keepPlaces(previous.slots, slots), rolling: true };
  });

  return (
    <Show when={roll()} fallback={props.value}>
      {(current) => (
        <span class={["rolling-number", { "is-rolling": current().rolling }]}>
          <span class="rolling-number-text">{props.value}</span>
          <span class="rolling-number-slots" aria-hidden="true">
            <For each={current().slots} keyed={(slot) => slot.place}>
              {(slot) => (
                <span class={["rolling-number-slot", { "is-closed": !slot().shown }]}>
                  <span
                    class={["rolling-number-cell", { "is-digit": slot().digit !== null }]}
                    data-text={slot().text}
                    style={{ "--rolling-number-digit": slot().digit ?? 0 }}
                  />
                </span>
              )}
            </For>
          </span>
        </span>
      )}
    </Show>
  );
}
