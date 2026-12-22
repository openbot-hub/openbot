import { constants } from "node:fs";
import { lstat, open, realpath } from "node:fs/promises";
import { join } from "node:path";
import { PAGE_FILE_LIMIT } from "@openbot/contracts/chat-visual";
import { isGameStudioProfile, WEB_GAME_FILE } from "@openbot/contracts/game-studio";
import type { AgentSummary } from "@openbot/contracts/ipc";
import { redactText } from "@openbot/logging";
import { Effect, Result, Schema } from "effect";
import { z } from "zod";
import type { DynamicToolResult } from "../protocol";
import { type GameBuildHost, gameProject } from "./game-build";
import { openBotToolFailure } from "./routine-tools";

const key = z.string().regex(/^(?:[a-zA-Z0-9]|Arrow(?:Left|Right|Up|Down)|Space|Enter|Escape|Shift)$/u);
const position = z.number().int().nonnegative();
const duration = z.number().int().min(1).max(3000);
const step = z.discriminatedUnion("action", [
  z.strictObject({ action: z.literal("press"), key, withKey: key.optional(), ms: duration.optional() }),
  z.strictObject({ action: z.literal("click"), x: position, y: position, ms: duration.optional() }),
  z.strictObject({ action: z.literal("move"), x: position, y: position }),
  z.strictObject({ action: z.literal("drag"), x: position, y: position, toX: position, toY: position, ms: duration }),
  z.strictObject({ action: z.literal("wait"), ms: duration }),
]);

const playtestSchema = z.strictObject({
  width: z.number().int().min(240).max(1280).optional(),
  height: z.number().int().min(150).max(900).optional(),
  steps: z
    .array(step)
    .max(20)
    .optional()
    .describe(
      "Use press with a letter, digit, Arrow key, Space, Enter, Escape or Shift. withKey holds a second key. For click, move and drag use x and y in screenshot pixels from the top left. Give drag an endpoint toX, toY and duration ms. Hold, drag or wait for 1 to 3000 ms. The total limit is 8000 ms.",
    ),
});

export const PLAYTEST_GAME_TOOL = {
  name: "playtest_game",
  description:
    "Test the current App Studio game. Builds a Godot project or a game.html first, then starts a fresh, isolated copy of the game at 800 by 450 by default. Returns before and after screenshots, visible text and printed lines after each step, and errors.",
  shape: playtestSchema.shape,
};

export type GameInput = z.infer<typeof step>;
export interface WebPlaytest {
  html: string;
  width: number;
  height: number;
  steps: GameInput[];
}

export interface GameObservation {
  text: string;
  canvases: string[];
  output: string[];
}

export interface WebPlaytestResult {
  frames: string[];
  observations: GameObservation[];
  issues: string[];
}

export class GamePlaytestFailed extends Schema.TaggedError<GamePlaytestFailed>()("GamePlaytestFailed", {
  reason: Schema.String,
}) {}

export type GamePlaytestHost = (test: WebPlaytest) => Effect.Effect<WebPlaytestResult, GamePlaytestFailed>;

const readGame = (workspace: string) =>
  Effect.tryPromise({
    try: async () => {
      const path = join(workspace, WEB_GAME_FILE);
      const info = await lstat(path);
      if (
        !info.isFile() ||
        !(await lstat(workspace)).isDirectory() ||
        (await realpath(path)) !== join(await realpath(workspace), WEB_GAME_FILE)
      )
        return null;
      if (info.size < 1 || info.size > PAGE_FILE_LIMIT) return null;
      const file = await open(path, constants.O_RDONLY | constants.O_NOFOLLOW | constants.O_NONBLOCK);
      try {
        const current = await file.stat();
        if (!current.isFile() || current.ino !== info.ino || current.dev !== info.dev || current.size !== info.size)
          return null;
        const bytes = Buffer.alloc(info.size);
        const { bytesRead } = await file.read(bytes, 0, bytes.length, 0);
        return bytesRead === info.size ? bytes.toString("utf8") : null;
      } finally {
        await file.close();
      }
    },
    catch: () => new GamePlaytestFailed({ reason: "Could not read the game's index.html." }),
  }).pipe(Effect.orElseSucceed(() => null));

export const playtestGame = Effect.fn("GameStudio.playtest")(function* (
  { play, build }: { play?: GamePlaytestHost | undefined; build?: GameBuildHost | undefined },
  agent: Pick<AgentSummary, "id" | "description" | "workspacePath" | "excludedFolders">,
  input: unknown,
  redact: (text: string) => string,
): Effect.fn.Return<DynamicToolResult> {
  if (!isGameStudioProfile(agent.description))
    return openBotToolFailure("Use this tool only in an App Studio project.");
  if (!play) return openBotToolFailure("This host has no game test service.");
  const parsed = playtestSchema.safeParse(input);
  if (!parsed.success)
    return openBotToolFailure("Invalid game test. Check the step names, keys, sizes and durations with tool_describe.");
  const args = parsed.data;
  const clean = (text: string) => redact(redactText(text)).slice(0, 600);
  const { width = 800, height = 450, steps = [] } = args;
  let ms = 0;
  for (const action of steps) {
    if (
      ("x" in action && (action.x >= width || action.y >= height)) ||
      (action.action === "drag" && (action.toX >= width || action.toY >= height))
    )
      return openBotToolFailure("Keep each pointer position inside the test window.");
    if (action.action !== "move") ms += action.ms ?? 80;
  }
  if (ms > 8000) return openBotToolFailure("Use at most 8000 ms of input in one game test.");
  const built = yield* (build?.build(gameProject(agent)) ?? Effect.succeed([])).pipe(Effect.result);
  if (Result.isFailure(built)) return openBotToolFailure(clean(built.failure.reason));
  const html = yield* readGame(agent.workspacePath);
  if (!html)
    return openBotToolFailure(
      "No game to test. Save the complete game at the workspace root first, as your instructions describe.",
    );
  return yield* play({ html, width, height, steps }).pipe(
    Effect.map(
      ({ frames, observations, issues }): DynamicToolResult => ({
        success: true,
        contentItems: [
          {
            type: "inputText",
            text: JSON.stringify({
              width,
              height,
              screenshots: steps.length ? ["before", "after"] : ["start"],
              states: observations.map(({ text, canvases, output }, afterStep) => ({
                afterStep,
                text: clean(text),
                canvases: canvases.map(clean),
                ...(output.length ? { printed: output.map(clean) } : {}),
              })),
              issues: [...built.success, ...issues].map(clean),
            }),
          },
          ...frames.map((imageUrl) => ({ type: "inputImage" as const, imageUrl })),
        ],
      }),
    ),
    Effect.catchTag("GamePlaytestFailed", (failure) => Effect.succeed(openBotToolFailure(failure.reason))),
  );
});
