import { readFile, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { type StudioStarter, WEB_GAME_FILE } from "@openbot/contracts/game-studio";
import { storedIO } from "../stored-state-effects";
import { studioStarterPage } from "./studio-starter-page";

export function openStudioStarter(workspace: string, starter: StudioStarter) {
  return storedIO(async () => {
    const template = await readFile(join(__dirname, "studio-starters", `${starter.app}.html`), "utf8");
    await writeFile(join(workspace, WEB_GAME_FILE), studioStarterPage(template, starter), { flag: "wx" });
  });
}
