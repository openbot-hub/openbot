import { join } from "node:path";
import { type GameEngineStatus, IDLE_GAME_ENGINE, type SaveGameAppResult } from "@openbot/contracts/game-studio";
import type { AppTranslate } from "@openbot/i18n";
import { app, net, shell } from "electron";
import type { GameProject } from "../backend/agent/game-build";
import { runCauseEffect } from "../backend/effect-boundary";
import { GameBuilder } from "./game-builder";
import { GameEngine } from "./game-engine";
import { gameEngineTarget } from "./game-engine-files";

export interface GameStudioHost {
  engine: GameEngine | undefined;
  builder: GameBuilder | undefined;
  engineStatus: () => GameEngineStatus;
  saveApp: (project: GameProject, title: string) => Promise<SaveGameAppResult>;
}

export function createGameStudioHost(headless: boolean, translate: AppTranslate): GameStudioHost {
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
  const builder = engine && new GameBuilder({ engine, engineLicense: join(licenses, "Godot-LICENSE"), translate });
  return {
    engine,
    builder,
    engineStatus: () => engine?.status() ?? IDLE_GAME_ENGINE,
    saveApp: async (project, title) => {
      if (!builder) return { kind: "failed", problem: "broken" };
      const { result, path } = await runCauseEffect(builder.saveApp(project, title, app.getPath("downloads")));
      if (path) shell.showItemInFolder(path);
      return result;
    },
  };
}
