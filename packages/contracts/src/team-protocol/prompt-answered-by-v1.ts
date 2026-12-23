import { INPUT_LIMITS } from "../input-limits";
import { type DynamicRecord, isDynamicRecord, isString } from "../runtime-values";
import { decodeTeamProtocolV2Json } from "./webrtc-framing";

export const TEAM_PROMPT_ANSWERED_BY_CAPABILITY = "prompt-answered-by-v1";

const MAXIMUM_DEPTH = 12;

type ResolutionVisitor = (messageId: string, resolution: DynamicRecord) => void;

function eachAnsweredPrompt(value: unknown, visit: ResolutionVisitor, depth: number): void {
  if (depth > MAXIMUM_DEPTH) return;
  if (Array.isArray(value)) {
    for (const item of value) eachAnsweredPrompt(item, visit, depth + 1);
    return;
  }
  if (!isDynamicRecord(value)) return;
  if (isString(value.id) && isDynamicRecord(value.questionPrompt)) {
    const resolution = value.questionPrompt.resolution;
    if (isDynamicRecord(resolution) && resolution.status === "answered") visit(value.id, resolution);
  }
  for (const child of Object.values(value)) eachAnsweredPrompt(child, visit, depth + 1);
}

function answeringAgents(source: unknown): ReadonlyMap<string, string> {
  const names = new Map<string, string>();
  eachAnsweredPrompt(
    source,
    (messageId, { answeredBy }) => {
      if (isString(answeredBy) && answeredBy.length > 0 && answeredBy.length <= INPUT_LIMITS.identifier)
        names.set(messageId, answeredBy);
    },
    0,
  );
  return names;
}

function apply(target: unknown, names: ReadonlyMap<string, string>): void {
  eachAnsweredPrompt(
    target,
    (messageId, resolution) => {
      const answeredBy = names.get(messageId);
      if (answeredBy !== undefined) Object.assign(resolution, { answeredBy });
    },
    0,
  );
}

export function addPromptAnsweringAgents(target: unknown, source: unknown): void {
  const names = answeringAgents(source);
  if (names.size > 0) apply(target, names);
}

export function withPromptAnsweringAgents(encoded: string, source: unknown): string {
  const names = answeringAgents(source);
  if (names.size === 0) return encoded;
  const value = decodeTeamProtocolV2Json(JSON.parse(encoded));
  apply(value, names);
  return JSON.stringify(value);
}
