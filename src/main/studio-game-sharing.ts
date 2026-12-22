import { createHash } from "node:crypto";
import { mkdir, mkdtemp, realpath, rm, writeFile } from "node:fs/promises";
import { extname, join } from "node:path";
import { SHARED_GAME_DESCRIPTION } from "@openbot/contracts/artifact-links";
import {
  GAME_ENGINE_SCRIPT,
  HOSTED_GAME_ENGINE_FOLDER,
  type StudioShareInput,
  type StudioShareProblem,
  type StudioShareResult,
  WEB_GAME_FILE,
} from "@openbot/contracts/game-studio";
import { HOSTED_SITE_UPLOAD_LIMITS } from "@openbot/contracts/hosted-sites";
import type { AgentSummary } from "@openbot/contracts/ipc";
import { isString } from "@openbot/contracts/runtime-values";
import { createOpenBotLogger, redactPostText, toLogValue } from "@openbot/logging";
import { Effect, Schema, Semaphore } from "effect";
import { gameProject } from "../backend/agent/game-build";
import { readFile } from "../backend/agent/game-source-files";
import type { StudioShareHost } from "../backend/agent/studio-share";
import { causeHelpers } from "../backend/effect-boundary";
import { isMissingFileError } from "../backend/file-errors";
import type { DashboardPageSites } from "./dashboard-page-publisher";
import { gamePageSource, htmlText } from "./game-page";
import { gameSources } from "./game-sources";
import type { SharedGame, SharedGamesStore } from "./shared-games-store";
import { isThreeGamePage } from "./three-game-builder";

export const SHARED_GAME_FOLDER = "shared-games";
const TITLE_LIMIT = 120;
const TEXT_FILE =
  /^\.(?:cfg|csv|css|gd|gdshader|gdshaderinc|godot|gltf|html|js|json|jsx|mjs|svg|tres|ts|tscn|tsx|txt|xml)$/iu;
const GONE = new Set(["site_deleted", "site_expired", "site_not_found"]);
const TOO_LARGE = new Set(["site_too_large", "file_too_large"]);
const logger = createOpenBotLogger("studio-game-sharing");

interface StudioGameSharingOptions {
  store: SharedGamesStore;
  sites: DashboardPageSites;
  folder: string;
  signedIn: () => boolean;
}

class StudioShareFailure extends Schema.TaggedError<StudioShareFailure>()("StudioShareFailure", {
  cause: Schema.Defect(),
}) {}

const { io, rewrap } = causeHelpers(StudioShareFailure);

function failureCode(cause: unknown): string | undefined {
  return cause instanceof Error && "code" in cause && isString(cause.code) ? cause.code : undefined;
}

function shareProblem(cause: unknown): StudioShareProblem {
  const code = failureCode(cause);
  if (code === "site_limit") return "limit";
  return code && TOO_LARGE.has(code) ? "large" : "failed";
}

function hostedPage(html: string, title: string): string {
  if (!gamePageSource(html)) return html;
  const name = htmlText(title);
  return html
    .replace(GAME_ENGINE_SCRIPT, `${HOSTED_GAME_ENGINE_FOLDER}boot.js`)
    .replace(
      "<head>",
      () => `<head><title>${name}</title><meta name="viewport" content="width=device-width,initial-scale=1">`,
    );
}

function contentHash(html: string): string {
  return createHash("sha256").update(html).digest("hex");
}

export class StudioGameSharing implements StudioShareHost {
  readonly #options: StudioGameSharingOptions;
  readonly #queue = Semaphore.makeUnsafe(1);
  #running = false;

  constructor(options: StudioGameSharingOptions) {
    this.#options = options;
  }

  start(): void {
    this.#running = true;
    this.resumeDeletes();
  }

  stop(): Effect.Effect<void> {
    this.#running = false;
    return this.#queue.withPermit(Effect.void);
  }

  request(input: StudioShareInput, agent: AgentSummary): Effect.Effect<StudioShareResult, StudioShareFailure> {
    if (input.kind === "status") return this.#status(agent);
    if (!this.#options.signedIn()) return Effect.succeed({ kind: "refused", problem: "signIn" });
    const operation = input.kind === "share" ? this.#share(agent) : this.#stopSharing(agent.id);
    return this.#queue.withPermit(
      operation.pipe(
        Effect.catch(({ cause }) =>
          Effect.sync((): StudioShareResult => {
            logger.warn("Could not change a shared game.", { kind: input.kind, cause: toLogValue(cause) });
            return { kind: "refused", problem: shareProblem(cause) };
          }),
        ),
        Effect.uninterruptible,
      ),
    );
  }

  removeAgent(agentId: string): Effect.Effect<void, StudioShareFailure> {
    return this.#queue.withPermit(
      Effect.suspend(() => {
        const game = this.#options.store.get(agentId);
        return game ? this.#options.store.requestDelete(game.siteId).pipe(rewrap) : Effect.void;
      }).pipe(Effect.tap(() => Effect.sync(this.resumeDeletes))),
    );
  }

  resumeDeletes = (): void => {
    const { store, signedIn } = this.#options;
    if (!this.#running || !signedIn() || !store.pendingDeletes().length) return;
    Effect.runFork(
      this.#queue.withPermit(
        Effect.forEach(
          store.pendingDeletes(),
          (siteId) =>
            Effect.suspend(() => (this.#running && signedIn() ? this.#deleteSite(siteId) : Effect.void)).pipe(
              Effect.catch(({ cause }) =>
                Effect.sync(() => logger.warn("Could not delete a shared game.", { cause: toLogValue(cause) })),
              ),
            ),
          { discard: true },
        ),
      ),
    );
  };

  #active(agentId: string): SharedGame | undefined {
    const game = this.#options.store.get(agentId);
    return game && game.expiresAt > Date.now() ? game : undefined;
  }

  readonly #status = Effect.fn("StudioGameSharing.status")(function* (
    this: StudioGameSharing,
    agent: AgentSummary,
  ): Effect.fn.Return<StudioShareResult> {
    const game = this.#active(agent.id);
    if (!game) return { kind: "private" };
    const html = yield* this.#page(agent).pipe(Effect.orElseSucceed(() => null));
    const current = html !== null && contentHash(hostedPage(html, agent.name)) === game.contentHash;
    return { kind: "shared", url: game.url, expiresAt: game.expiresAt, current };
  });

  readonly #share = Effect.fn("StudioGameSharing.share")(function* (
    this: StudioGameSharing,
    agent: AgentSummary,
  ): Effect.fn.Return<StudioShareResult, StudioShareFailure> {
    const source = yield* this.#page(agent);
    if (source === null) return { kind: "refused", problem: "empty" };
    if (yield* this.#holdsSecret(agent, source)) return { kind: "refused", problem: "secret" };
    const html = hostedPage(source, agent.name);
    if (Buffer.byteLength(html) > HOSTED_SITE_UPLOAD_LIMITS.totalBytes) return { kind: "refused", problem: "large" };
    const previous = this.#active(agent.id);
    const site = yield* this.#publish(html, agent.name.slice(0, TITLE_LIMIT), previous?.siteId);
    const expiresAt = Date.parse(site.expiresAt ?? "");
    const game = { siteId: site.id, url: site.url, expiresAt, contentHash: contentHash(html) };
    const saved = Number.isFinite(expiresAt)
      ? this.#options.store.set(agent.id, game).pipe(rewrap)
      : Effect.fail(new StudioShareFailure({ cause: new Error("The site has no end date.") }));
    yield* saved.pipe(
      Effect.tapError(() =>
        site.id === previous?.siteId ? Effect.void : this.#deleteSite(site.id).pipe(Effect.ignore),
      ),
    );
    return { kind: "shared", url: game.url, expiresAt, current: true };
  });

  #stopSharing(agentId: string): Effect.Effect<StudioShareResult, StudioShareFailure> {
    const game = this.#options.store.get(agentId);
    const removed = game ? this.#deleteSite(game.siteId) : Effect.void;
    return removed.pipe(Effect.as({ kind: "private" as const }));
  }

  #deleteSite(siteId: string): Effect.Effect<void, StudioShareFailure> {
    const { sites, store } = this.#options;
    return sites.delete(siteId).pipe(
      Effect.catch((failure) => (GONE.has(failureCode(failure.cause) ?? "") ? Effect.void : Effect.fail(failure))),
      rewrap,
      Effect.andThen(() => store.forgetSite(siteId).pipe(rewrap)),
    );
  }

  #publish(html: string, title: string, siteId?: string) {
    const { sites, folder } = this.#options;
    return Effect.acquireUseRelease(
      io(async () => {
        await mkdir(folder, { recursive: true, mode: 0o700 });
        return mkdtemp(join(folder, "share-"));
      }),
      (directory) => {
        const input = { sourcePath: directory, title, description: SHARED_GAME_DESCRIPTION };
        const publish = sites.publish(input, [folder]);
        return io(() => writeFile(join(directory, WEB_GAME_FILE), html, { mode: 0o600 })).pipe(
          Effect.andThen(() =>
            siteId === undefined
              ? publish
              : sites
                  .replace({ ...input, siteId }, [folder])
                  .pipe(
                    Effect.catch((failure) =>
                      GONE.has(failureCode(failure.cause) ?? "") ? publish : Effect.fail(failure),
                    ),
                  ),
          ),
          rewrap,
        );
      },
      (directory) => io(() => rm(directory, { recursive: true, force: true })).pipe(Effect.ignore),
    );
  }

  #page(agent: AgentSummary): Effect.Effect<string | null, StudioShareFailure> {
    return io(async () => {
      try {
        const path = join(await realpath(agent.workspacePath), WEB_GAME_FILE);
        return (await readFile(path, HOSTED_SITE_UPLOAD_LIMITS.totalBytes * 4))?.toString("utf8") ?? null;
      } catch (error) {
        if (isMissingFileError(error)) return null;
        throw error;
      }
    });
  }

  #holdsSecret(agent: AgentSummary, html: string): Effect.Effect<boolean, StudioShareFailure> {
    const isPrivate = (text: string) => redactPostText(text) !== text;
    const godot = !!gamePageSource(html);
    if (!godot && isPrivate(html)) return Effect.succeed(true);
    if (!godot && !isThreeGamePage(html)) return Effect.succeed(false);
    return io(async () =>
      (await gameSources(gameProject(agent))).some(
        ({ path, bytes }) => TEXT_FILE.test(extname(path)) && isPrivate(bytes.toString("utf8")),
      ),
    );
  }
}
