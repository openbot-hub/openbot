import type { PermissionOption, RequestPermissionRequest } from "@agentclientprotocol/sdk";
import { INPUT_LIMITS } from "@openbot/contracts/input-limits";
import { type DynamicRecord, isString } from "@openbot/contracts/runtime-values";
import { getArray, getRecord, getString } from "./protocol";

const PERMISSION_QUESTION_ID = "question-0";
const TOOL_KINDS_WITH_EFFECTS = new Set(["execute", "edit", "delete", "move"]);

export interface AcpPermissionQuestion {
  readonly question: DynamicRecord | null;
  optionId(result: unknown): string | null;
}

export function acpPermissionQuestion(
  toolCall: RequestPermissionRequest["toolCall"],
  toolKind: string | null | undefined,
  options: readonly PermissionOption[],
): AcpPermissionQuestion | null {
  if (options.length < 2 || options.some((option) => option.kind !== "allow_once")) return null;
  if (TOOL_KINDS_WITH_EFFECTS.has(toolKind ?? "")) return null;
  const labels = getArray(toolCall.rawInput, "options");
  const choices = options.map((option, index) => choiceOf(option, labels[index]));
  const optionIds = new Map(choices.map((choice, index) => [choice.label, options[index]?.optionId ?? ""]));
  const optionId = (result: unknown) => {
    const answer = getArray(getRecord(getRecord(result, "answers"), PERMISSION_QUESTION_ID), "answers").find(isString);
    return (answer && optionIds.get(answer)) || null;
  };
  if (optionIds.size !== options.length) return { question: null, optionId };
  const title = toolCall.title?.trim() ?? "";
  const asked = getString(toolCall.rawInput, "question")?.trim() || title;
  const header = asked !== title && title.endsWith(`: ${asked}`) ? title.slice(0, -(asked.length + 2)).trim() : "";
  return {
    question: {
      id: PERMISSION_QUESTION_ID,
      ...(header ? { header: header.slice(0, INPUT_LIMITS.promptHeader) } : {}),
      ...(asked ? { question: bounded(asked, INPUT_LIMITS.promptQuestion) } : {}),
      isSecret: false,
      options: choices,
    },
    optionId,
  };
}

function choiceOf(option: PermissionOption, label: unknown): { label: string; description: string } {
  const named = isString(label) && option.name.startsWith(`${label}: `);
  return {
    label: bounded(named ? label : option.name, INPUT_LIMITS.promptOptionLabel),
    description: named ? bounded(option.name.slice(label.length + 2), INPUT_LIMITS.promptOptionDescription) : "",
  };
}

function bounded(text: string, limit: number): string {
  return text.length > limit ? `${text.slice(0, limit - 1)}…` : text;
}
