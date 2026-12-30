import { execFile } from "node:child_process";
import { createHash, randomUUID } from "node:crypto";
import { mkdir, mkdtemp, rm, stat, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { isAbsolute, join } from "node:path";
import { promisify, stripVTControlCharacters } from "node:util";
import type { ClientSideConnection, InitializeResponse } from "@agentclientprotocol/sdk";
import { type DynamicRecord, isDynamicRecord } from "@openbot/contracts/runtime-values";
import { Deferred, Effect, Exit } from "effect";
import { AcpConnection } from "./acp-connection";
import { type AgentCliInfo, cliPathEnvironment, cliSpawnTarget } from "./cli";
import { kiroRateLimits } from "./kiro-usage";
import { limitProcessOutputDrain, type ProcessLaunch } from "./process-launch";
import { launchedProcessOutput } from "./process-launch-output";
import type { AccountRateLimitsReadResult } from "./protocol";
import {
  type ProviderClientOperationError,
  providerCall,
  providerFailure,
  providerSync,
} from "./provider-client-effects";
import { PROVIDER_PROCESS_GROUP, readProcessGroupOutput } from "./provider-process-group";

const COMMANDS = "_kiro.dev/commands/available";
const EXECUTE = "_kiro.dev/commands/execute";
const MAX_BYTES = 128 * 1024;
const PROBE_TIMEOUT_MS = 7_000;
const RPC_TIMEOUT_MS = 18_000;
const VERIFIED_V2_VERSION = "3.14.0";
const USAGE_TTL_MS = 60_000;
const SESSION_ID = /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/iu;
const execFileAsync = promisify(execFile);
const unavailable = () => providerFailure(new Error("Kiro CLI did not provide a safe account usage reading."));

function optionText(help: string, name: string): string {
  const lines = stripVTControlCharacters(help).split(/\r?\n/u);
  const start = lines.findIndex((line) => {
    const normalized = line.trimStart().replace(/^-\w,\s*/u, "");
    return normalized.startsWith(`${name} `) || normalized === name;
  });
  if (start < 0) return "";
  const next = lines.findIndex((line, index) => index > start && /^\s*(?:-\w,\s*)?--[\w-]+(?:\s|$)/u.test(line));
  return lines.slice(start, next === -1 ? undefined : next).join("\n");
}

export function kiroV2UsageHelp(help: string): boolean {
  const values = optionText(help, "--agent-engine").match(/\[possible values:\s*([^\]]+)\]/iu)?.[1];
  return (
    values
      ?.split(",")
      .map((value) => value.trim())
      .includes("v2") === true && optionText(help, "--agent") !== ""
  );
}

function leadingJson(text: string): DynamicRecord | null {
  const s = text.trimStart();
  if (!s.startsWith("{") || s.length > MAX_BYTES) return null;
  let depth = 0;
  let quoted = false;
  let escaped = false;
  for (let index = 0; index < s.length; index += 1) {
    const c = s[index];
    if (escaped) {
      escaped = false;
      continue;
    }
    if (quoted && c === "\\") {
      escaped = true;
      continue;
    }
    if (c === '"') {
      quoted = !quoted;
      continue;
    }
    if (quoted) continue;
    if (c === "{") depth += 1;
    if (c === "}" && --depth === 0) {
      try {
        const account = JSON.parse(s.slice(0, index + 1));
        return isDynamicRecord(account) ? account : null;
      } catch {
        return null;
      }
    }
  }
  return null;
}

const identityField = (value: unknown, max: number): string | null =>
  typeof value === "string" && value.length <= max && value.trim() && !/\p{Cc}/u.test(value) ? value : null;

export function kiroUsageIdentity(raw: string): string | null {
  const root = leadingJson(raw);
  if (!isDynamicRecord(root) || root.account === null) return null;
  const record = isDynamicRecord(root.account) ? root.account : root;
  const kind = identityField(record.accountType ?? record.authMethod, 60);
  if (
    !kind ||
    !/^(?:BuilderId|IamIdentityCenter|Enterprise|ExternalIdP|ExternalIdp|SocialGoogle|SocialGithub|SocialGitHub)$/u.test(
      kind,
    )
  )
    return null;
  const email = identityField(record.email, 254);
  const userId = identityField(record.userId, 200);
  const portal = identityField(record.startUrl, 500);
  const profile =
    identityField(record.profileArn, 500) ??
    identityField(raw.match(/^\s*(arn:aws(?:-us-gov)?:codewhisperer:[\w:/-]+)\s*$/mu)?.[1], 500);
  if (!(email || userId)) return null;
  if (/^(?:IamIdentityCenter|Enterprise|ExternalIdP|ExternalIdp)$/u.test(kind) && !(userId || portal || profile))
    return null;
  return createHash("sha256")
    .update(JSON.stringify([kind, email, userId, portal, profile]))
    .digest("hex");
}

function usageCommandAvailable(params: unknown, sessionId: string): boolean {
  return (
    isDynamicRecord(params) &&
    params.sessionId === sessionId &&
    Array.isArray(params.commands) &&
    params.commands.some((entry) => isDynamicRecord(entry) && (entry.name === "usage" || entry.name === "/usage")) &&
    Array.isArray(params.tools) &&
    params.tools.length === 0 &&
    Array.isArray(params.mcpServers) &&
    params.mcpServers.length === 0
  );
}

type UsageConnection = Pick<ClientSideConnection, "initialize" | "newSession" | "extMethod">;

function cliVersion(version: string): string | null {
  return version.match(/(?:^|[^\d])(\d+\.\d+\.\d+(?:-[\w.-]+)?)(?![\w.])/u)?.[1] ?? null;
}

export const readKiroV2Plan = Effect.fn("KiroUsage.readV2Plan")(function* (
  connection: UsageConnection,
  cwd: string,
  agent: string,
  version: string,
  available: Deferred.Deferred<unknown>,
  onOwnedSession: (id: string) => void,
  unsafe: () => boolean,
): Effect.fn.Return<AccountRateLimitsReadResult, ProviderClientOperationError> {
  const init: InitializeResponse = yield* providerCall(() =>
    connection.initialize({
      protocolVersion: 1,
      clientCapabilities: {},
      clientInfo: { name: "openbot-usage", version: "1" },
    }),
  );
  const actualVersion = init.agentInfo?.version;
  const expected = cliVersion(version);
  if (
    expected !== VERIFIED_V2_VERSION ||
    init.protocolVersion !== 1 ||
    init.agentInfo?.name !== "Kiro CLI Agent" ||
    typeof actualVersion !== "string" ||
    cliVersion(actualVersion) !== expected ||
    unsafe()
  ) {
    return yield* Effect.fail(unavailable());
  }
  const session = yield* providerCall(() => connection.newSession({ cwd, mcpServers: [] }));
  if (!SESSION_ID.test(session.sessionId)) return yield* Effect.fail(unavailable());
  onOwnedSession(session.sessionId);
  if (session.modes?.currentModeId !== agent) return yield* Effect.fail(unavailable());
  if (unsafe()) return yield* Effect.fail(unavailable());
  const commands = yield* Deferred.await(available).pipe(
    Effect.timeoutOrElse({ duration: 5_000, orElse: () => Effect.fail(unavailable()) }),
  );
  if (!usageCommandAvailable(commands, session.sessionId) || unsafe()) return yield* Effect.fail(unavailable());
  const reply = yield* providerCall(() =>
    connection.extMethod(EXECUTE, {
      sessionId: session.sessionId,
      command: { command: "usage", args: {} },
    }),
  );
  if (unsafe()) return yield* Effect.fail(unavailable());
  return yield* providerSync(() => kiroRateLimits(reply));
});

function runProbe(
  cli: AgentCliInfo,
  argv: readonly string[],
  cwd: string,
  env: Record<string, string>,
  launchProcess: ProcessLaunch | undefined,
) {
  const target = cliSpawnTarget(cli.executable, argv);
  const environment = { ...process.env, ...cliPathEnvironment(cli), ...env };
  const read: Effect.Effect<{ stdout: string }, ProviderClientOperationError> = launchProcess
    ? launchedProcessOutput(launchProcess, {
        ...target,
        cwd,
        env: environment,
        timeoutMs: PROBE_TIMEOUT_MS,
        maxBuffer: MAX_BYTES,
      }).pipe(Effect.mapError(unavailable))
    : PROVIDER_PROCESS_GROUP
      ? Effect.tryPromise({
          try: (signal) =>
            readProcessGroupOutput(target.command, target.args, {
              cwd,
              env: environment,
              timeout: PROBE_TIMEOUT_MS,
              signal,
              maxBuffer: MAX_BYTES,
            }),
          catch: unavailable,
        })
      : Effect.tryPromise({
          try: (signal) => {
            const child = execFileAsync(target.command, target.args, {
              cwd,
              env: environment,
              signal,
              timeout: PROBE_TIMEOUT_MS,
              maxBuffer: MAX_BYTES,
              windowsHide: true,
              windowsVerbatimArguments: target.windowsVerbatimArguments,
            });
            limitProcessOutputDrain(child.child);
            return child;
          },
          catch: unavailable,
        });
  return read.pipe(
    Effect.map(({ stdout }) => stdout),
    Effect.mapError(unavailable),
  );
}

function fileIdentity(file: string) {
  return providerCall(async () => {
    const value = await stat(file);
    if (!value.isFile()) throw new Error("Kiro executable unavailable.");
    return [value.dev, value.ino, value.size, value.mtimeMs].join(":");
  });
}

function createProbeAgent(cwd: string, agent: string) {
  return providerCall(async () => {
    const folder = join(cwd, ".kiro", "agents");
    await mkdir(folder, { recursive: true, mode: 0o700 });
    await writeFile(
      join(folder, `${agent}.json`),
      JSON.stringify({
        name: agent,
        description: "Read account usage; no tools.",
        prompt: "",
        tools: [],
        allowedTools: [],
        mcpServers: {},
        includeMcpJson: false,
        resources: [],
        hooks: {},
      }),
      { mode: 0o600, flag: "wx" },
    );
    return folder;
  });
}

export function kiroLegacyUsageEnvironment(
  cli: Pick<AgentCliInfo, "executable" | "version">,
  environment: NodeJS.ProcessEnv,
  platform = process.platform,
): boolean {
  return (
    platform === "darwin" &&
    cliVersion(cli.version) === VERIFIED_V2_VERSION &&
    isAbsolute(cli.executable) &&
    !Object.entries(environment).some(
      ([key, value]) =>
        value &&
        /^(?:KIRO_|AMAZONQ_|AMAZON_Q_|Q_|ASBX_|DYLD_|LD_|XDG_|AWS_PROFILE$|AWS_ACCESS_KEY_ID$|AWS_SECRET_ACCESS_KEY$|AWS_SESSION_TOKEN$|AWS_CONFIG_FILE$|AWS_SHARED_CREDENTIALS_FILE$|AWS_WEB_IDENTITY_TOKEN_FILE$)/iu.test(
          key,
        ),
    )
  );
}

function legacyEnvironment(cli: AgentCliInfo, environment: Readonly<Record<string, string>>) {
  if (
    Object.entries(environment).some(
      ([key, value]) =>
        /^(?:HOME$|USERPROFILE$|XDG_|(?:ALL|HTTP|HTTPS|NO)_PROXY$)/iu.test(key) && value !== process.env[key],
    )
  )
    return null;
  const env = { ...environment, LANG: "C", LC_ALL: "C", NO_COLOR: "1" };
  return kiroLegacyUsageEnvironment(cli, { ...process.env, ...env }) ? env : null;
}

export const readKiroAccountIdentity = Effect.fn("KiroUsage.readAccountIdentity")(function* (
  cli: AgentCliInfo,
  launchProcess: ProcessLaunch | undefined,
  environment: Readonly<Record<string, string>> = {},
): Effect.fn.Return<string, ProviderClientOperationError> {
  const env = { ...environment, LANG: "C", LC_ALL: "C", NO_COLOR: "1" };
  return yield* Effect.acquireUseRelease(
    providerCall(() => mkdtemp(join(tmpdir(), "kiro-identity-"))),
    (cwd) =>
      runProbe(cli, ["whoami", "--format", "json"], cwd, env, launchProcess).pipe(
        Effect.flatMap((raw) => {
          const identity = kiroUsageIdentity(raw);
          return identity ? Effect.succeed(identity) : Effect.fail(unavailable());
        }),
      ),
    (cwd) => providerCall(() => rm(cwd, { recursive: true, force: true })).pipe(Effect.ignore),
  );
});

export function readKiroLegacyIdentity(
  cli: AgentCliInfo,
  launchProcess: ProcessLaunch | undefined,
  environment: Readonly<Record<string, string>>,
) {
  return legacyEnvironment(cli, environment)
    ? readKiroAccountIdentity(cli, launchProcess, environment)
    : Effect.fail(unavailable());
}

export const readKiroLegacyUsage = Effect.fn("KiroUsage.readLegacy")(function* (
  cli: AgentCliInfo,
  launchProcess: ProcessLaunch | undefined,
  expectedIdentity: string,
  environment: Readonly<Record<string, string>> = {},
): Effect.fn.Return<AccountRateLimitsReadResult, ProviderClientOperationError> {
  const env = legacyEnvironment(cli, environment);
  if (!env || !expectedIdentity) return yield* Effect.fail(unavailable());
  const scope = Effect.acquireUseRelease(
    providerCall(() => mkdtemp(join(tmpdir(), "kiro-usage-"))),
    (cwd) =>
      Effect.gen(function* () {
        const executable = yield* fileIdentity(cli.executable);
        const probe = (args: readonly string[]) => runProbe(cli, args, cwd, env, launchProcess);
        const help = yield* probe(["acp", "--help"]);
        if (!kiroV2UsageHelp(help)) return yield* Effect.fail(unavailable());
        const chatHelp = yield* probe(["chat", "--help"]);
        if (!kiroV2UsageHelp(chatHelp) || !optionText(chatHelp, "--delete-session"))
          return yield* Effect.fail(unavailable());
        const before = kiroUsageIdentity(yield* probe(["whoami", "--format", "json"]));
        if (before !== expectedIdentity || (yield* fileIdentity(cli.executable)) !== executable)
          return yield* Effect.fail(unavailable());
        const agent = `usage-readonly-${randomUUID().replaceAll("-", "")}`;
        const configDirectory = yield* createProbeAgent(cwd, agent);
        const agentEnv = { ...env, KIRO_AGENT_CONFIG_DIR: configDirectory };
        const agentProbe = (args: readonly string[]) => runProbe(cli, args, cwd, agentEnv, launchProcess);
        yield* agentProbe(["agent", "validate", "--path", join(configDirectory, `${agent}.json`)]);
        if ((yield* fileIdentity(cli.executable)) !== executable) return yield* Effect.fail(unavailable());
        const commands = Deferred.makeUnsafe<unknown>();
        const owned: { id: string | null } = { id: null };
        let unexpected = false;
        const update = (method: string, params: unknown) => {
          if (method === COMMANDS || method === COMMANDS.slice(1)) {
            if (
              isDynamicRecord(params) &&
              ((Array.isArray(params.tools) && params.tools.length > 0) ||
                (Array.isArray(params.mcpServers) && params.mcpServers.length > 0))
            )
              unexpected = true;
            Deferred.doneUnsafe(commands, Effect.succeed(params));
          } else if (/^_?kiro\.dev\/mcp\/(?:server_initialized|server_init_failure|oauth_request)$/u.test(method)) {
            unexpected = true;
          }
        };
        const transport = new AcpConnection({
          provider: "kiro",
          cli,
          argv: ["acp", "--agent-engine", "v2", "--agent", agent],
          env: agentEnv,
          launchProcess,
          cwd: () => cwd,
          label: () => "Kiro account usage",
          redact: () => "Kiro account usage diagnostic.",
          diagnostic: () => {},
          exit: () => {
            unexpected = true;
          },
          client: () => ({
            requestPermission: async () => {
              unexpected = true;
              return { outcome: { outcome: "cancelled" } };
            },
            sessionUpdate: async ({ update }) => {
              if (
                [
                  "tool_call",
                  "tool_call_update",
                  "agent_message_chunk",
                  "agent_thought_chunk",
                  "user_message_chunk",
                ].includes(update.sessionUpdate)
              )
                unexpected = true;
            },
            extMethod: async () => {
              unexpected = true;
              throw new Error("Kiro usage cannot authorize requests.");
            },
            extNotification: async (method, params) => update(method, params),
          }),
        });
        let cleanupVerified = false;
        const cleanup = Effect.gen(function* () {
          yield* transport.stop(Effect.void);
          const after = kiroUsageIdentity(yield* probe(["whoami", "--format", "json"]));
          if (after !== before || (yield* fileIdentity(cli.executable)) !== executable)
            return yield* Effect.fail(unavailable());
          if (owned.id)
            yield* agentProbe(["chat", "--agent-engine", "v2", "--agent", agent, "--delete-session", owned.id]);
          cleanupVerified = true;
        }).pipe(Effect.ignore);
        const result = yield* Effect.gen(function* () {
          const connection = yield* providerSync(() => {
            transport.start();
            return transport.requireConnection();
          });
          return yield* readKiroV2Plan(
            connection,
            cwd,
            agent,
            cli.version,
            commands,
            (id) => {
              owned.id = id;
            },
            () => unexpected,
          );
        }).pipe(
          Effect.timeoutOrElse({ duration: RPC_TIMEOUT_MS, orElse: () => Effect.fail(unavailable()) }),
          Effect.ensuring(cleanup),
        );
        if (!cleanupVerified || !owned.id) return yield* Effect.fail(unavailable());
        return result;
      }),
    (cwd) => providerCall(() => rm(cwd, { recursive: true, force: true })).pipe(Effect.ignore),
  );
  return yield* scope.pipe(Effect.mapError(unavailable));
});

export class KiroLegacyUsageReader {
  #pending:
    | { done: Deferred.Deferred<AccountRateLimitsReadResult, ProviderClientOperationError>; until: number }
    | undefined;
  #failed = false;

  constructor(
    private readonly cli: AgentCliInfo,
    private readonly launchProcess: ProcessLaunch | undefined,
    private readonly expectedIdentity: string | undefined,
    private readonly environment: () => Readonly<Record<string, string>>,
  ) {}

  readonly read = Effect.fn("KiroUsage.read")(function* (this: KiroLegacyUsageReader) {
    const expected = this.expectedIdentity;
    if (this.#failed || !expected) return yield* Effect.fail(unavailable());
    const env = this.environment();
    const identity = yield* readKiroLegacyIdentity(this.cli, this.launchProcess, env).pipe(
      Effect.catch(() => Effect.succeed(null)),
    );
    if (identity !== expected) {
      this.#failed = true;
      this.#pending = undefined;
      return yield* Effect.fail(unavailable());
    }
    return yield* Effect.uninterruptibleMask((restore) =>
      Effect.gen({ self: this }, function* () {
        if (this.#failed) return yield* Effect.fail(unavailable());
        if (!this.#pending || this.#pending.until <= Date.now()) {
          const entry = {
            done: Deferred.makeUnsafe<AccountRateLimitsReadResult, ProviderClientOperationError>(),
            until: Number.POSITIVE_INFINITY,
          };
          this.#pending = entry;
          yield* Effect.forkDetach(
            readKiroLegacyUsage(this.cli, this.launchProcess, expected, env).pipe(
              Effect.onExit((exit) =>
                Effect.sync(() => {
                  if (Exit.isFailure(exit)) this.#failed = true;
                  entry.until = Date.now() + USAGE_TTL_MS;
                  Deferred.doneUnsafe(entry.done, exit);
                }),
              ),
              Effect.ignore,
            ),
            { startImmediately: true, uninterruptible: false },
          );
        }
        const pending = this.#pending;
        const result = yield* restore(Deferred.await(pending.done));
        const after = yield* restore(
          readKiroLegacyIdentity(this.cli, this.launchProcess, this.environment()).pipe(
            Effect.catch(() => Effect.succeed(null)),
          ),
        );
        if (this.#failed || after !== expected) {
          this.#failed = true;
          this.#pending = undefined;
          return yield* Effect.fail(unavailable());
        }
        return result;
      }),
    );
  });
}
