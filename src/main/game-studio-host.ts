import { writeFile } from "node:fs/promises";
import { basename, join } from "node:path";
import {
  browserGamePage,
  type GameEngineStatus,
  IDLE_GAME_ENGINE,
  type SaveGameAppResult,
} from "@openbot/contracts/game-studio";
import type { AppTranslate } from "@openbot/i18n";
import { sourceText } from "@openbot/i18n/source";
import { Effect } from "effect";
import { app, net, shell } from "electron";
import type { GameBuildHost, GameProject } from "../backend/agent/game-build";
import { runCauseEffect } from "../backend/effect-boundary";
import { GameBuilder } from "./game-builder";
import { GameEngine } from "./game-engine";
import { gameEngineTarget } from "./game-engine-files";
import { threeGameHost } from "./three-game-builder";

function isExistingFile(error: unknown): boolean {
  return error !== null && typeof error === "object" && "code" in error && error.code === "EEXIST";
}

async function writeRemoteExport(folder: string, title: string, html: string): Promise<string> {
  const name = title.replace(/[^a-z0-9._-]+/giu, "-").replace(/^-+|-+$/gu, "") || "app";
  for (let number = 1; ; number += 1) {
    const path = join(folder, `${name}${number > 1 ? ` ${number}` : ""}.html`);
    try {
      await Effect.runPromise(
        Effect.tryPromise({
          try: () => writeFile(path, html, { encoding: "utf8", flag: "wx" }),
          catch: (error) => error,
        }),
      );
      return path;
    } catch (error) {
      if (isExistingFile(error)) continue;
      throw new Error(sourceText("error.team.requestFailed"));
    }
  }
}

export interface GameStudioHost {
  engine: GameEngine | undefined;
  builder: GameBuildHost;
  engineStatus: () => GameEngineStatus;
  saveApp: (project: GameProject, title: string, copied: boolean) => Promise<SaveGameAppResult>;
  exportWeb: (project: GameProject, title: string) => Promise<SaveGameAppResult>;
  exportRemoteWeb: (agentId: string, title: string, html: string) => Promise<SaveGameAppResult>;
  openExport: (agentId: string) => Promise<void>;
}

export function createGameStudioHost(headless: boolean, threeLibrary: string, translate: AppTranslate): GameStudioHost {
  const target = headless ? null : gameEngineTarget(process.platform, process.arch);
  const engine = target
    ? new GameEngine({
        directory: join(app.getPath("userData"), "game-engine"),
        target,
        fetch: (input, init) => net.fetch(input, init),
      })
    : undefined;
  const licenses = app.isPackaged
    ? join(process.resourcesPath, "licenses")
    : join(app.getAppPath(), "build", "licenses");
  const godot =
    engine && new GameBuilder({ engine, engineLicense: join(licenses, "Godot-LICENSE"), threeLibrary, translate });
  const builder = godot ?? threeGameHost(threeLibrary);
  const exports = new Map<string, string>();
  return {
    engine,
    builder,
    engineStatus: () => engine?.status() ?? IDLE_GAME_ENGINE,
    saveApp: async (project, title, copied) => {
      if (!godot) return { kind: "failed", problem: "broken" };
      const { result, path } = await runCauseEffect(godot.saveApp(project, title, app.getPath("downloads"), copied));
      if (path) shell.showItemInFolder(path);
      return result;
    },
    exportWeb: async (project, title) => {
      const operation =
        builder.exportWeb?.(project, title, app.getPath("downloads")) ??
        Effect.succeed({ result: { kind: "failed" as const, problem: "broken" as const } });
      const result = await runCauseEffect(operation);
      if (result.path) exports.set(project.id, result.path);
      return result.result;
    },
    exportRemoteWeb: async (agentId, title, html) => {
      const path = await writeRemoteExport(app.getPath("downloads"), title, browserGamePage(html));
      exports.set(agentId, path);
      return { kind: "saved", name: basename(path) };
    },
    openExport: async (agentId) => {
      const path = exports.get(agentId);
      if (!path) throw new Error(sourceText("error.team.requestFailed"));
      const error = await shell.openPath(path);
      if (error) throw new Error(sourceText("error.team.requestFailed"));
    },
  };
}
