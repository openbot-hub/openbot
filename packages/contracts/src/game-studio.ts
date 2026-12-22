import { CHAT_VISUAL_PAGE_LIMIT } from "./chat-visual";
import { integerInRange, isBoundedString, isIdentifier } from "./ipc-bounded-values";
import { isDynamicRecord, isOneOf } from "./runtime-values";

export const GAME_STUDIO_PROFILE = "You are App Studio. Help a beginner make one small, playable game.";
const LEGACY_STUDIO_PROFILE = "You are Game Studio. Help a beginner make one small, playable game.";
export const WEB_GAME_FILE = "index.html";
export const GODOT_PROJECT_FILE = "project.godot";

export function isGameStudioProfile(description: string): boolean {
  return description.startsWith(GAME_STUDIO_PROFILE) || description.startsWith(LEGACY_STUDIO_PROFILE);
}

export function isStudioProject(profile: { description: string }): boolean {
  return isGameStudioProfile(profile.description);
}

export function hasStudioGame(files: readonly string[]): boolean {
  return files.includes(WEB_GAME_FILE) || files.includes(GODOT_PROJECT_FILE);
}

export const GAME_PROBLEMS = ["offline", "space", "broken"] as const;
export type GameProblem = (typeof GAME_PROBLEMS)[number];

export interface GameEngineStatus {
  downloading: number | null;
  building: string[];
  problems: Record<string, GameProblem>;
}

export const IDLE_GAME_ENGINE: GameEngineStatus = { downloading: null, building: [], problems: {} };

export function isGameEngineStatus(value: unknown): value is GameEngineStatus {
  return (
    isDynamicRecord(value) &&
    (value.downloading === null ||
      (typeof value.downloading === "number" && value.downloading >= 0 && value.downloading <= 1)) &&
    Array.isArray(value.building) &&
    value.building.every(isIdentifier) &&
    isDynamicRecord(value.problems) &&
    Object.entries(value.problems).every(([id, problem]) => isIdentifier(id) && isOneOf(GAME_PROBLEMS, problem))
  );
}

export type SaveGameAppResult =
  | { kind: "saved"; name: string }
  | { kind: "empty" }
  | { kind: "failed"; problem: GameProblem };

export function isSaveGameAppResult(value: unknown): value is SaveGameAppResult {
  if (!isDynamicRecord(value)) return false;
  if (value.kind === "saved") return isBoundedString(value.name, 255);
  return value.kind === "empty" || (value.kind === "failed" && isOneOf(GAME_PROBLEMS, value.problem));
}

export function parseGameAppInput(value: unknown): { agentId: string } {
  if (isDynamicRecord(value) && isIdentifier(value.agentId)) return { agentId: value.agentId };
  throw new Error("Invalid App Studio app request.");
}

export const STUDIO_VERSIONS_PAGE = 40;

export interface StudioVersion {
  id: string;
  number: number;
  savedAt: number;
  messageId?: string;
  restoredFrom?: number;
}

export type StudioHistoryInput =
  | { kind: "list"; agentId: string; before?: string }
  | { kind: "preview"; agentId: string; version: string }
  | { kind: "restore"; agentId: string; version: string; current: string };

export type StudioHistoryResult =
  | { kind: "versions"; items: StudioVersion[]; older: boolean; canRestore: boolean; busy: boolean }
  | { kind: "web"; html: string }
  | { kind: "empty" }
  | { kind: "restored"; version: string; previous: string }
  | { kind: "busy" }
  | { kind: "changed" }
  | { kind: "unavailable" };

export function isStudioVersionId(value: unknown): value is string {
  return typeof value === "string" && /^[a-f0-9]{40}$/u.test(value);
}

export function parseStudioHistoryInput(value: unknown): StudioHistoryInput {
  if (isDynamicRecord(value) && isIdentifier(value.agentId)) {
    const { kind, agentId, version, current, before } = value;
    if (kind === "list" && (before === undefined || isStudioVersionId(before)))
      return { kind, agentId, ...(before ? { before } : {}) };
    if (kind === "preview" && isStudioVersionId(version)) return { kind, agentId, version };
    if (kind === "restore" && isStudioVersionId(version) && isStudioVersionId(current) && version !== current)
      return { kind, agentId, version, current };
  }
  throw new Error("Invalid App Studio history request.");
}

function isStudioVersion(value: unknown): value is StudioVersion {
  return (
    isDynamicRecord(value) &&
    isStudioVersionId(value.id) &&
    integerInRange(value.number, 1, Number.MAX_SAFE_INTEGER) &&
    integerInRange(value.savedAt, 0, 8_640_000_000_000_000) &&
    (value.messageId === undefined || isIdentifier(value.messageId)) &&
    (value.restoredFrom === undefined || integerInRange(value.restoredFrom, 1, value.number - 1))
  );
}

export function isStudioHistoryResult(value: unknown): value is StudioHistoryResult {
  if (!isDynamicRecord(value)) return false;
  switch (value.kind) {
    case "versions":
      return (
        Array.isArray(value.items) &&
        value.items.length <= STUDIO_VERSIONS_PAGE &&
        value.items.every(isStudioVersion) &&
        typeof value.older === "boolean" &&
        typeof value.canRestore === "boolean" &&
        typeof value.busy === "boolean"
      );
    case "web":
      return isBoundedString(value.html, CHAT_VISUAL_PAGE_LIMIT);
    case "restored":
      return isStudioVersionId(value.version) && isStudioVersionId(value.previous) && value.version !== value.previous;
    default:
      return isOneOf(["empty", "busy", "changed", "unavailable"] as const, value.kind);
  }
}
