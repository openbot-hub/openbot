import { createOpenBotLogger } from "@openbot/logging";
import { Effect } from "effect";
import type { GameEngine } from "./game-engine";
import { GAME_ENGINE_VERSION } from "./game-engine-files";

const logger = createOpenBotLogger("game-engine");
export const GAME_ENGINE_SCHEME = "openbot-game-engine";
export const GAME_ENGINE_ORIGIN = `${GAME_ENGINE_SCHEME}://engine`;
export const GAME_ENGINE_SCRIPT = `${GAME_ENGINE_ORIGIN}/${GAME_ENGINE_VERSION}/boot.js`;

const JAVASCRIPT = "text/javascript; charset=utf-8";
const FILES = new Map([
  ["boot.js", { name: "godot.js", type: JAVASCRIPT }],
  ["index.wasm", { name: "godot.wasm", type: "application/wasm" }],
  ["index.audio.worklet.js", { name: "godot.audio.worklet.js", type: JAVASCRIPT }],
  ["index.audio.position.worklet.js", { name: "godot.audio.position.worklet.js", type: JAVASCRIPT }],
]);

const BOOT = `
;(() => {
  const page = document.documentElement;
  const base = new URL("index", document.currentScript.src).href;
  const start = async () => {
    const text = atob(document.getElementById("game-pack").textContent);
    const packed = Uint8Array.from(text, (character) => character.charCodeAt(0));
    const stream = new Blob([packed]).stream().pipeThrough(new DecompressionStream("gzip"));
    const pack = await new Response(stream).arrayBuffer();
    const engine = new Engine({ canvasResizePolicy: 2, executable: base, focusCanvas: true });
    await Promise.all([engine.init(base), engine.preloadFile(pack, "index.pck")]);
    await engine.start({ args: ["--main-pack", "index.pck"] });
    page.dataset.game = "running";
  };
  start().catch((error) => {
    page.dataset.game = "failed";
    console.error("The game engine did not start. " + error);
  });
})();
`;

export async function gameEngineResponse(
  engine: GameEngine,
  variant: "web" | "webTest",
  address: string,
): Promise<Response> {
  const [, version, file = "", ...rest] = new URL(address).pathname.split("/");
  const served = FILES.get(file);
  if (!served || version !== GAME_ENGINE_VERSION || rest.length) return new Response(null, { status: 404 });
  return Effect.runPromise(
    engine.webFile(variant, served.name).pipe(
      Effect.map((bytes) => {
        const body = file === "boot.js" ? Buffer.concat([bytes, Buffer.from(BOOT)]) : bytes;
        return new Response(new Uint8Array(body), {
          headers: {
            "Access-Control-Allow-Origin": "*",
            "Cache-Control": "no-store",
            "Content-Type": served.type,
            "X-Content-Type-Options": "nosniff",
          },
        });
      }),
      Effect.catch(() =>
        Effect.sync(() => {
          logger.warn("A game page could not load the game engine.", { file });
          return new Response(null, { status: 503 });
        }),
      ),
    ),
  );
}
