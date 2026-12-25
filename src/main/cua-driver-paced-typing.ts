import { type DynamicRecord, isDynamicRecord } from "@openbot/contracts/runtime-values";
import { parseAnswerLine } from "./cua-driver-structured-text";

const TYPE_TEXT_TOOL = "type_text";
const RUN_STEPS_TOOL = "run_steps";
export const TYPE_TEXT_NAMES: ReadonlySet<string> = new Set([TYPE_TEXT_TOOL, "type"]);
const TYPING_DELAY = "delay_ms";
const PACED_TYPING_DELAY_MS = 8;
const PACED_TYPING_MAX_CHARS = 500;
const LINE_BREAK_TAB_OR_TAG = /[\n\r\t]|<\/|<[A-Za-z](?:[^<]*[^\s<>&])?(?<!\s\d)>/u;
const CLOSED_BY = new Map([
  [")", "("],
  ["]", "["],
  ["}", "{"],
]);
const OPENING = new Set(CLOSED_BY.values());
const QUOTES = new Set(['"', "'", "`"]);
const WORD = /[\p{L}\p{N}_]/u;

export function typingTakesDelay(tools: readonly unknown[]): boolean | null {
  const typing = tools.find((tool) => isDynamicRecord(tool) && tool.name === TYPE_TEXT_TOOL);
  if (!isDynamicRecord(typing)) return null;
  if (!isDynamicRecord(typing.input_schema)) return false;
  const { properties } = typing.input_schema;
  return isDynamicRecord(properties) && properties[TYPING_DELAY] !== undefined;
}

export function withPacedTyping(line: string): string {
  if (!line.includes(`"${TYPE_TEXT_TOOL}"`) && !line.includes(`"${RUN_STEPS_TOOL}"`)) return line;
  const parsed = parseAnswerLine(line);
  if (parsed?.method !== "call" || !isDynamicRecord(parsed.args)) return line;
  const args =
    parsed.name === TYPE_TEXT_TOOL
      ? paced(parsed.args, PACED_TYPING_MAX_CHARS).args
      : parsed.name === RUN_STEPS_TOOL
        ? withPacedSteps(parsed.args)
        : parsed.args;
  return args === parsed.args ? line : JSON.stringify({ ...parsed, args });
}

function withPacedSteps(args: DynamicRecord): DynamicRecord {
  const original = args.steps;
  if (!Array.isArray(original)) return args;
  let budget = PACED_TYPING_MAX_CHARS;
  const steps = original.map((step) => {
    if (!isDynamicRecord(step)) return step;
    const result = pacedStep(step, budget);
    budget -= result.used;
    return result.step;
  });
  return steps.every((step, index) => step === original[index]) ? args : { ...args, steps };
}

function pacedStep(step: DynamicRecord, budget: number): { step: DynamicRecord; used: number } {
  if (typeof step.tool === "string") {
    if (!TYPE_TEXT_NAMES.has(step.tool)) return { step, used: 0 };
    if (!isDynamicRecord(step.args)) {
      const flat = paced(step, budget);
      return { step: flat.args, used: flat.used };
    }
    const nested = paced(step.args, budget);
    return { step: nested.args === step.args ? step : { ...step, args: nested.args }, used: nested.used };
  }
  const name = [...TYPE_TEXT_NAMES].find((candidate) => isDynamicRecord(step[candidate]));
  const named = name === undefined ? null : step[name];
  if (name === undefined || !isDynamicRecord(named)) return { step, used: 0 };
  const keyed = paced(named, budget);
  return { step: keyed.args === named ? step : { ...step, [name]: keyed.args }, used: keyed.used };
}

function paced(args: DynamicRecord, budget: number): { args: DynamicRecord; used: number } {
  if (Object.hasOwn(args, TYPING_DELAY) || typeof args.text !== "string") return { args, used: 0 };
  const length = [...args.text].length;
  if (length > budget || editorCanComplete(args.text)) return { args, used: 0 };
  return { args: { ...args, [TYPING_DELAY]: PACED_TYPING_DELAY_MS }, used: length };
}

function editorCanComplete(text: string): boolean {
  if (LINE_BREAK_TAB_OR_TAG.test(text)) return true;
  const open: string[] = [];
  let previous = "";
  for (const character of text) {
    const opening = CLOSED_BY.get(character);
    if (opening !== undefined) {
      if (open.pop() !== opening) return true;
    } else if (QUOTES.has(character) && open.at(-1) === character) open.pop();
    else if (OPENING.has(character) || (QUOTES.has(character) && !WORD.test(previous))) open.push(character);
    previous = character;
  }
  return open.length > 0;
}
