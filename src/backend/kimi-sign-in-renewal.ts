import { RequestError } from "@agentclientprotocol/sdk";
import { createOpenBotLogger } from "@openbot/logging";
import { Deferred, Effect, Fiber, Option, Schedule, Schema, type Scope } from "effect";
import { AcpConnection } from "./acp-connection";
import { USAGE_RETRY_MAX_MS, USAGE_RETRY_MS } from "./agent/usage-read-gate";
import { type AgentCliInfo, kimiRenewsSignInAtStart } from "./cli";
import { type KimiSavedSignIn, kimiSignInExpired, readKimiSavedSignIn } from "./kimi-usage";
import type { ProcessLaunch } from "./process-launch";

const logger = createOpenBotLogger("kimi-sign-in-renewal");

const RENEWAL_WAIT_MS = 20_000;
const RENEWAL_PROCESS_LIMIT_MS = 2 * 60_000;
const RENEWAL_INTERVAL_MS = 60_000;
const SIGN_IN_CHECK_MS = 200;

class KimiSignInRenewalFailed extends Schema.TaggedError<KimiSignInRenewalFailed>()("KimiSignInRenewalFailed", {
  cause: Schema.Defect(),
}) {}

interface KimiSignInRenewalOptions {
  readonly cli: AgentCliInfo;
  readonly environment: Readonly<Record<string, string>>;
  readonly scope: Scope.Scope;
  readonly launchProcess?: ProcessLaunch | undefined;
}

const canRenew = (signIn: KimiSavedSignIn) =>
  signIn.managed && signIn.refreshToken !== null && kimiSignInExpired(signIn);

export class KimiSignInRenewal {
  #running: Fiber.Fiber<void> | null = null;
  #startedAt = 0;
  #waitedOut = false;
  #resetReadAt = 0;
  #resetAttempts = 0;
  #nextResetAttemptAt = 0;

  readonly renew = Effect.fn("KimiSignInRenewal.renew")(function* (
    this: KimiSignInRenewal,
    options: KimiSignInRenewalOptions,
    background = false,
  ) {
    if (!kimiRenewsSignInAtStart(options.cli.version)) return;
    if (!this.#running || (this.#waitedOut && !background)) {
      if (this.#startedJustNow()) return;
      const signIn = yield* readKimiSavedSignIn(false, { ...process.env, ...options.environment });
      if (Option.isNone(signIn) || !canRenew(signIn.value)) return;
      if (!background) this.#startedAt = Date.now();
      this.#waitedOut = false;
      const running: Fiber.Fiber<void> = yield* runUntilRenewed(options).pipe(
        Effect.ensuring(
          Effect.sync(() => {
            if (this.#running === running) this.#running = null;
          }),
        ),
        Effect.forkIn(options.scope),
      );
      this.#running = running;
    }
    yield* Fiber.join(this.#running).pipe(
      Effect.timeoutOrElse({
        duration: RENEWAL_WAIT_MS,
        orElse: () =>
          Effect.sync(() => {
            this.#waitedOut = true;
          }),
      }),
    );
  });

  #startedJustNow(): boolean {
    const sinceStart = Date.now() - this.#startedAt;
    return sinceStart >= 0 && sinceStart < RENEWAL_INTERVAL_MS;
  }

  triedAfterReset(readAt: number): boolean {
    return this.#resetAttempts > 0 && this.#resetReadAt === readAt;
  }

  readonly renewAfterReset = Effect.fn("KimiSignInRenewal.renewAfterReset")(function* (
    this: KimiSignInRenewal,
    options: KimiSignInRenewalOptions,
    readAt: number,
  ) {
    if (readAt !== this.#resetReadAt) {
      this.#resetReadAt = readAt;
      this.#resetAttempts = 0;
      this.#nextResetAttemptAt = 0;
    }
    if (this.#startedJustNow() || Date.now() < this.#nextResetAttemptAt) return;
    this.#nextResetAttemptAt = Date.now() + Math.min(USAGE_RETRY_MS * 2 ** this.#resetAttempts, USAGE_RETRY_MAX_MS);
    this.#resetAttempts += 1;
    yield* this.renew.call(this, options, true);
  });
}

const runUntilRenewed = Effect.fn("KimiSignInRenewal.run")(
  function* (options: KimiSignInRenewalOptions) {
    yield* Effect.acquireUseRelease(
      Effect.try({
        try: () => startKimi(options),
        catch: (cause) => new KimiSignInRenewalFailed({ cause }),
      }),
      (connection) =>
        Effect.raceFirst(
          Effect.tryPromise({
            try: () => connection.requireConnection().initialize({ protocolVersion: 1, clientCapabilities: {} }),
            catch: (cause) => new KimiSignInRenewalFailed({ cause }),
          }).pipe(Effect.andThen(waitForNewSignIn({ ...process.env, ...options.environment }))),
          connection.ended ? Deferred.await(connection.ended).pipe(Effect.asVoid) : Effect.never,
        ),
      (connection) => connection.stop(Effect.void).pipe(Effect.ignore),
    );
  },
  Effect.timeoutOrElse({ duration: RENEWAL_PROCESS_LIMIT_MS, orElse: () => Effect.void }),
  Effect.catch(() => Effect.sync(() => logger.warn("Kimi did not start to renew its sign-in."))),
);

function startKimi({ cli, environment, launchProcess }: KimiSignInRenewalOptions): AcpConnection {
  const connection = new AcpConnection({
    provider: "kimi",
    cli,
    argv: ["acp"],
    env: { ...environment },
    launchProcess,
    label: () => "Kimi",
    redact: () => "",
    diagnostic: () => undefined,
    exit: () => undefined,
    client: () => ({
      requestPermission: () => Promise.reject(RequestError.methodNotFound("session/request_permission")),
      sessionUpdate: () => Promise.resolve(),
    }),
  });
  connection.start();
  return connection;
}

const waitForNewSignIn = (env: NodeJS.ProcessEnv) =>
  readKimiSavedSignIn(false, env).pipe(
    Effect.repeat({
      until: (signIn) => Option.isSome(signIn) && !kimiSignInExpired(signIn.value),
      schedule: Schedule.spaced(SIGN_IN_CHECK_MS),
    }),
    Effect.asVoid,
  );
