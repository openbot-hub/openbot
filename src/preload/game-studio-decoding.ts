import {
  type GameEngineStatus,
  isGameEngineStatus,
  isSaveGameAppResult,
  isStudioHistoryResult,
  isStudioShareResult,
  type SaveGameAppResult,
  type StudioHistoryResult,
  type StudioShareResult,
} from "@openbot/contracts/game-studio";
import { isStudioAppResult, type StudioAppResult } from "@openbot/contracts/studio-apps";

export function decodeStudioHistory(value: unknown): StudioHistoryResult {
  if (!isStudioHistoryResult(value)) throw new Error("Invalid App Studio history response.");
  return value;
}

export function decodeStudioShare(value: unknown): StudioShareResult {
  if (!isStudioShareResult(value)) throw new Error("Invalid App Studio share response.");
  return value;
}

export function decodeStudioApp(value: unknown): StudioAppResult {
  if (!isStudioAppResult(value)) throw new Error("Invalid App Studio data response.");
  return value;
}

export function decodeStudioCapture(value: unknown): Uint8Array {
  if (!(value instanceof Uint8Array)) throw new Error("Invalid App Studio picture response.");
  return value;
}

export function decodeGameEngineStatus(value: unknown): GameEngineStatus {
  if (!isGameEngineStatus(value)) throw new Error("Invalid game engine status.");
  return value;
}

export function decodeGameFullScreen(value: unknown): boolean {
  if (typeof value !== "boolean") throw new Error("Invalid game window state.");
  return value;
}

export function decodeSaveGameApp(value: unknown): SaveGameAppResult {
  if (!isSaveGameAppResult(value)) throw new Error("Invalid App Studio app response.");
  return value;
}
