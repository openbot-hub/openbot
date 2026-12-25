import { INPUT_LIMITS } from "../input-limits";
import { isBoundedString } from "../ipc-bounded-values";
import { type DynamicRecord, isDynamicRecord } from "../runtime-values";
import { eachPromptQuestion } from "./prompt-detail-v1";
import { decodeTeamProtocolV2Json } from "./webrtc-framing";

export const TEAM_PROMPT_OPTION_PREVIEW_CAPABILITY = "prompt-option-preview-v1";

interface OptionPreview {
  index: number;
  label: unknown;
  preview: string;
}

function optionPreviews(question: DynamicRecord): OptionPreview[] {
  if (!Array.isArray(question.options)) return [];
  return question.options.flatMap((option: unknown, index) =>
    isDynamicRecord(option) &&
    isBoundedString(option.preview, INPUT_LIMITS.promptOptionPreview) &&
    option.preview.length > 0
      ? [{ index, label: option.label, preview: option.preview }]
      : [],
  );
}

function collect(source: unknown): Map<string, OptionPreview[]> {
  const previews = new Map<string, OptionPreview[]>();
  eachPromptQuestion(source, (key, question) => {
    const found = optionPreviews(question);
    if (found.length > 0) previews.set(key, found);
  });
  return previews;
}

function apply(target: unknown, previews: ReadonlyMap<string, readonly OptionPreview[]>): void {
  eachPromptQuestion(target, (key, question) => {
    const found = previews.get(key);
    if (!found || !Array.isArray(question.options)) return;
    for (const [index, option] of question.options.entries()) {
      if (!isDynamicRecord(option)) continue;
      const source = found.find((item) => item.index === index && item.label === option.label);
      if (source) Object.assign(option, { preview: source.preview });
    }
  });
}

export function addPromptOptionPreviews(target: unknown, source: unknown): void {
  const previews = collect(source);
  if (previews.size > 0) apply(target, previews);
}

export function withPromptOptionPreviews(encoded: string, source: unknown): string {
  const previews = collect(source);
  if (previews.size === 0) return encoded;
  const value = decodeTeamProtocolV2Json(JSON.parse(encoded));
  apply(value, previews);
  return JSON.stringify(value);
}
