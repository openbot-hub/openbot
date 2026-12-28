import { isGameStudioProfile } from "@openbot/contracts/game-studio";
import type { AgentSummary } from "@openbot/contracts/ipc";
import { redactText } from "@openbot/logging";
import { Effect, Result } from "effect";
import type { DynamicToolResult } from "../protocol";
import { type GameBuildHost, gameProject } from "./game-build";
import { openBotToolFailure } from "./openbot-tool-result";

export const BUILD_GAME_TOOL = {
  name: "build_game",
  description: "Build the current App Studio app and return build issues. Use this before playtest_game.",
  shape: {},
};

export const buildGame = Effect.fn("GameStudio.build")(function* (
  build: GameBuildHost | undefined,
  agent: Pick<AgentSummary, "description" | "workspacePath" | "id" | "excludedFolders">,
  redact: (text: string) => string,
): Effect.fn.Return<DynamicToolResult> {
  if (!isGameStudioProfile(agent.description))
    return openBotToolFailure("Use this tool only in an App Studio project.");
  if (!build) return openBotToolFailure("This host has no game build service.");
  const clean = (text: string) => redact(redactText(text)).slice(0, 600);
  const result = yield* build.build(gameProject(agent)).pipe(Effect.result);
  if (Result.isFailure(result)) return openBotToolFailure(clean(result.failure.reason));
  return {
    success: true,
    contentItems: [{ type: "inputText", text: JSON.stringify({ issues: result.success.map(clean) }) }],
  };
});
