import { AGENT_RUNTIME_TEXT_LIMIT } from "../ipc-agent-runtime";
import { isBoundedString } from "../ipc-bounded-values";
import { type DynamicRecord, isDynamicRecord, isNumber, isString } from "../runtime-values";
import { decodeTeamProtocolV2Json } from "./webrtc-framing";

export const TEAM_PROMPT_FORM_TITLE_CAPABILITY = "prompt-form-title-v1";

function openPrompts(value: unknown): readonly unknown[] {
  if (!isDynamicRecord(value)) return [];
  if (isDynamicRecord(value.payload)) return openPrompts(value.payload);
  if (value.type === "prompt") return [value];
  if (value.type === "runtime-snapshot" && isDynamicRecord(value.snapshot)) {
    const { pendingPrompts } = value.snapshot;
    return Array.isArray(pendingPrompts) ? pendingPrompts : [];
  }
  return value.type === undefined && Array.isArray(value.prompts) ? value.prompts : [];
}

function promptKey(prompt: DynamicRecord): string | null {
  if (!isString(prompt.requestId) && !isNumber(prompt.requestId)) return null;
  return JSON.stringify([prompt.agentId ?? prompt.botId, prompt.threadId, prompt.turnId, prompt.requestId]);
}

function formTitles(source: unknown): ReadonlyMap<string, string> {
  const titles = new Map<string, string>();
  for (const prompt of openPrompts(source)) {
    if (!isDynamicRecord(prompt) || !isBoundedString(prompt.formTitle, AGENT_RUNTIME_TEXT_LIMIT)) continue;
    const key = promptKey(prompt);
    if (key && prompt.formTitle.length > 0) titles.set(key, prompt.formTitle);
  }
  return titles;
}

function apply(target: unknown, titles: ReadonlyMap<string, string>): void {
  for (const prompt of openPrompts(target)) {
    if (!isDynamicRecord(prompt)) continue;
    const key = promptKey(prompt);
    const formTitle = key ? titles.get(key) : undefined;
    if (formTitle !== undefined) Object.assign(prompt, { formTitle });
  }
}

export function addPromptFormTitles(target: unknown, source: unknown): void {
  const titles = formTitles(source);
  if (titles.size > 0) apply(target, titles);
}

export function withPromptFormTitles(encoded: string, source: unknown): string {
  const titles = formTitles(source);
  if (titles.size === 0) return encoded;
  const value = decodeTeamProtocolV2Json(JSON.parse(encoded));
  apply(value, titles);
  return JSON.stringify(value);
}
