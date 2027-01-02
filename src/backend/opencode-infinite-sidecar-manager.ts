import { type ChildProcess, spawn } from "node:child_process";
import { constants as fsConstants } from "node:fs";
import { access, readdir, stat } from "node:fs/promises";
import { delimiter, isAbsolute, join, resolve } from "node:path";
import { Effect } from "effect";
import { OpenCodeInfiniteClient, type OpenCodeInfiniteStatus } from "./opencode-infinite-client";

const START_TIMEOUT_MS = 20_000;
const HEALTH_INTERVAL_MS = 150;
const STOP_GRACE_PERIOD_MS = 1_500;

export type OpenCodeInfiniteSidecarState =
  | { readonly kind: "stopped" }
  | { readonly kind: "adopted"; readonly status: OpenCodeInfiniteStatus }
  | { readonly kind: "owned"; readonly status: OpenCodeInfiniteStatus };

export class OpenCodeInfiniteSidecarManager {
  readonly #client: OpenCodeInfiniteClient;
  readonly #binaryPath?: string;
  readonly #spawnProcess: typeof spawn;
  readonly #startTimeoutMs: number;
  readonly #healthIntervalMs: number;
  readonly #stopGracePeriodMs: number;
  #child: ChildProcess | null = null;
  #starting: Promise<OpenCodeInfiniteSidecarState> | null = null;
  #stopped = false;

  constructor(
    options: {
      readonly client?: OpenCodeInfiniteClient;
      readonly binaryPath?: string;
      readonly spawnProcess?: typeof spawn;
      readonly startTimeoutMs?: number;
      readonly healthIntervalMs?: number;
      readonly stopGracePeriodMs?: number;
    } = {},
  ) {
    this.#client = options.client ?? new OpenCodeInfiniteClient();
    this.#binaryPath = options.binaryPath?.trim() || process.env.INFINITE_SIDECAR?.trim() || undefined;
    this.#spawnProcess = options.spawnProcess ?? spawn;
    this.#startTimeoutMs = options.startTimeoutMs ?? START_TIMEOUT_MS;
    this.#healthIntervalMs = options.healthIntervalMs ?? HEALTH_INTERVAL_MS;
    this.#stopGracePeriodMs = options.stopGracePeriodMs ?? STOP_GRACE_PERIOD_MS;
  }

  start(): Effect.Effect<OpenCodeInfiniteSidecarState, Error> {
    return Effect.tryPromise({
      try: () => {
        if (this.#stopped) return Promise.resolve({ kind: "stopped" as const });
        if (this.#starting) return this.#starting;
        this.#starting = this.#startOnce().finally(() => {
          this.#starting = null;
        });
        return this.#starting;
      },
      catch: (error) => (error instanceof Error ? error : new Error(String(error))),
    });
  }

  async #startOnce(): Promise<OpenCodeInfiniteSidecarState> {
    const alreadyHealthy = await this.#client.isHealthy();
    if (this.#stopped) return { kind: "stopped" };
    if (alreadyHealthy) {
      const status = await this.#client.getStatus();
      return this.#stopped ? { kind: "stopped" } : { kind: "adopted", status };
    }
    const binaryPath = await this.#resolveBinaryPath();
    if (this.#stopped) return { kind: "stopped" };

    const child = this.#spawnProcess(binaryPath, [], {
      stdio: "ignore",
      windowsHide: true,
      detached: false,
    });
    this.#child = child;
    const spawnError: { error: Error | null } = { error: null };
    child.once("error", (error) => {
      spawnError.error = error;
      if (this.#child === child) this.#child = null;
    });
    child.once("exit", () => {
      if (this.#child === child) this.#child = null;
    });

    try {
      const deadline = Date.now() + this.#startTimeoutMs;
      while (Date.now() < deadline) {
        if (this.#stopped) {
          this.#stopOwnedChild(child);
          return { kind: "stopped" };
        }
        if (spawnError.error) {
          throw new Error(`OpenCode Infinite sidecar failed to start: ${spawnError.error.message}`);
        }
        const healthy = await this.#client.isHealthy();
        if (this.#stopped) {
          this.#stopOwnedChild(child);
          return { kind: "stopped" };
        }
        if (healthy) {
          if (this.#child !== child) {
            throw new Error("OpenCode Infinite sidecar exited while its control API was becoming healthy.");
          }
          const status = await this.#client.getStatus();
          if (this.#stopped) {
            this.#stopOwnedChild(child);
            return { kind: "stopped" };
          }
          if (this.#child !== child) {
            throw new Error("OpenCode Infinite sidecar exited while its status was being read.");
          }
          return { kind: "owned", status };
        }
        if (this.#child !== child) {
          throw new Error("OpenCode Infinite sidecar exited before its control API became healthy.");
        }
        await new Promise((resolve) => setTimeout(resolve, this.#healthIntervalMs));
      }

      throw new Error(`OpenCode Infinite sidecar did not become healthy within ${this.#startTimeoutMs} ms.`);
    } catch (cause) {
      // Any failure after spawn must not leave an OpenBot-owned sidecar behind.
      this.#stopOwnedChild(child);
      throw cause;
    }
  }

  async #resolveBinaryPath(): Promise<string> {
    if (this.#binaryPath) {
      if (!isAbsolute(this.#binaryPath)) {
        throw new Error("OpenCode Infinite sidecar path must be absolute.");
      }
      const binaryInfo = await stat(this.#binaryPath);
      if (!binaryInfo.isFile()) {
        throw new Error("OpenCode Infinite sidecar path must point to a file.");
      }
      await access(this.#binaryPath, process.platform === "win32" ? undefined : fsConstants.X_OK);
      return this.#binaryPath;
    }

    const executableName = process.platform === "win32" ? "infinite-sidecar.exe" : "infinite-sidecar";
    const candidates = [
      ...(await this.#installedPluginBinaryCandidates(executableName)),
      ...(process.env.PATH ?? "")
        .split(delimiter)
        .filter(Boolean)
        .map((directory) => resolve(directory, executableName)),
    ];
    for (const candidate of candidates) {
      try {
        const binaryInfo = await stat(candidate);
        if (!binaryInfo.isFile()) continue;
        await access(candidate, process.platform === "win32" ? undefined : fsConstants.X_OK);
        return candidate;
      } catch {}
    }

    throw new Error(
      "OpenCode Infinite sidecar is not running and no executable was found in the default plugin installation, PATH, or configured overrides. Set sidecarPath or INFINITE_SIDECAR to its absolute executable path, or set INFINITE_INSTALL_DIR to the install root.",
    );
  }

  async #installedPluginBinaryCandidates(executableName: string): Promise<string[]> {
    const windows = process.platform === "win32";
    const dataDirectory = windows
      ? process.env.LOCALAPPDATA?.trim() || process.env.USERPROFILE?.trim()
      : process.env.XDG_DATA_HOME?.trim() ||
        (process.env.HOME?.trim() ? join(process.env.HOME.trim(), ".local", "share") : undefined);
    const installRoot = process.env.INFINITE_INSTALL_DIR?.trim();
    const installDirectories = [
      ...(installRoot && isAbsolute(installRoot) ? [installRoot] : []),
      ...(dataDirectory && isAbsolute(dataDirectory)
        ? [
            windows
              ? join(dataDirectory, "Programs", "opencode-infinite-plugin")
              : join(dataDirectory, "opencode-infinite-plugin"),
          ]
        : []),
    ];
    const pluginDirectories: string[] = [];
    for (const installDirectory of installDirectories) {
      try {
        const versionsDirectory = join(installDirectory, "versions");
        const entries = await readdir(versionsDirectory, { withFileTypes: true });
        const versions: { directory: string; modifiedAt: number }[] = [];
        for (const entry of entries) {
          if (!entry.isDirectory() || !/^\d+\.\d+\.\d+(?:-\d+)?$/u.test(entry.name)) continue;
          const directory = join(versionsDirectory, entry.name);
          try {
            const info = await stat(directory);
            versions.push({ directory, modifiedAt: info.mtimeMs });
          } catch {}
        }
        versions.sort((left, right) => right.modifiedAt - left.modifiedAt);
        pluginDirectories.push(...versions.map((version) => join(version.directory, "plugin")));
      } catch {}
      pluginDirectories.push(join(installDirectory, "plugin"));
    }
    return this.#pluginSidecarCandidates(pluginDirectories, executableName);
  }

  #pluginSidecarCandidates(pluginDirectories: readonly string[], executableName: string): string[] {
    return pluginDirectories.flatMap((pluginDirectory) => [
      join(pluginDirectory, "sidecar", "bin", executableName),
      join(pluginDirectory, "sidecar", "target", "release", executableName),
      join(pluginDirectory, "sidecar", "target", "debug", executableName),
    ]);
  }

  state(): Effect.Effect<OpenCodeInfiniteSidecarState, Error> {
    return Effect.tryPromise({
      try: async () => {
        if (this.#stopped || !(await this.#client.isHealthy())) return { kind: "stopped" } as const;
        const status = await this.#client.getStatus();
        if (this.#stopped) return { kind: "stopped" } as const;
        return this.#child ? { kind: "owned" as const, status } : { kind: "adopted" as const, status };
      },
      catch: (error) => (error instanceof Error ? error : new Error(String(error))),
    });
  }

  snapshot(): Effect.Effect<
    {
      readonly state: Exclude<OpenCodeInfiniteSidecarState, { readonly kind: "stopped" }>;
      readonly options: import("./opencode-infinite-client").OpenCodeInfiniteOptions;
    },
    Error
  > {
    return Effect.tryPromise({
      try: async () => {
        if (this.#stopped || !(await this.#client.isHealthy())) {
          throw new Error("OpenCode Infinite is not running.");
        }
        const status = await this.#client.getStatus();
        if (this.#stopped) throw new Error("OpenCode Infinite is shutting down.");
        const state = this.#child ? { kind: "owned" as const, status } : { kind: "adopted" as const, status };
        const options = await this.#client.getOptions();
        if (this.#stopped) throw new Error("OpenCode Infinite is shutting down.");
        return { state, options };
      },
      catch: (error) => (error instanceof Error ? error : new Error(String(error))),
    });
  }

  rotate(): Effect.Effect<import("./opencode-infinite-client").OpenCodeInfiniteActionResult, Error> {
    return this.#runControl(() => this.#client.rotate());
  }

  checkIp(): Effect.Effect<import("./opencode-infinite-client").OpenCodeInfiniteActionResult, Error> {
    return this.#runControl(() => this.#client.checkIp());
  }

  clearBurned(): Effect.Effect<import("./opencode-infinite-client").OpenCodeInfiniteActionResult, Error> {
    return this.#runControl(() => this.#client.clearBurned());
  }

  setMode(
    mode: import("./opencode-infinite-client").OpenCodeInfiniteMode,
  ): Effect.Effect<import("./opencode-infinite-client").OpenCodeInfiniteActionResult, Error> {
    return this.#runControl(() => this.#client.setMode(mode));
  }

  setAutoRoute(
    enabled: boolean,
  ): Effect.Effect<import("./opencode-infinite-client").OpenCodeInfiniteActionResult, Error> {
    return this.#runControl(() => this.#client.setAutoRoute(enabled));
  }

  #runControl<T>(operation: () => Promise<T>): Effect.Effect<T, Error> {
    return Effect.tryPromise({
      try: async () => {
        if (this.#stopped || !(await this.#client.isHealthy())) {
          throw new Error("OpenCode Infinite is not running or its control API is unhealthy.");
        }
        if (this.#stopped) throw new Error("OpenCode Infinite is shutting down.");
        return operation();
      },
      catch: (error) => (error instanceof Error ? error : new Error(String(error))),
    });
  }

  stop(): Effect.Effect<void> {
    return Effect.sync(() => {
      if (this.#stopped) return;
      this.#stopped = true;
      const child = this.#child;
      if (child) this.#stopOwnedChild(child);
    });
  }

  #stopOwnedChild(child: ChildProcess): void {
    if (this.#child !== child) return;
    // Clear ownership before signalling so concurrent shutdown paths cannot
    // signal the same child twice or mistake it for a live managed sidecar.
    this.#child = null;
    // Some sidecars or wrapper processes may not honour SIGTERM. Escalate only
    // against the exact child spawned by this manager, never an adopted process.
    const escalation = setTimeout(() => {
      if (child.exitCode !== null || child.signalCode !== null) return;
      try {
        child.kill("SIGKILL");
      } catch {
        // The process may have exited between the state check and kill().
      }
    }, this.#stopGracePeriodMs);
    child.once("exit", () => clearTimeout(escalation));
    child.once("close", () => clearTimeout(escalation));
    escalation.unref?.();

    try {
      child.kill("SIGTERM");
    } catch {
      // Keep the escalation armed if graceful termination itself fails.
    }
  }
}
