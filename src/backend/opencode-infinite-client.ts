import { readFile } from "node:fs/promises";
import { join } from "node:path";

const DEFAULT_CONTROL_URL = "http://127.0.0.1:18130";
const PROXY_ENV_NAMES = new Set([
  "HTTP_PROXY",
  "HTTPS_PROXY",
  "ALL_PROXY",
  "http_proxy",
  "https_proxy",
  "all_proxy",
  "NO_PROXY",
  "no_proxy",
]);
const LOCAL_NO_PROXY = ["localhost", "127.0.0.1", "::1"];

export type OpenCodeInfiniteMode =
  | "AUTO"
  | "WARP"
  | "TOR"
  | "PROXY"
  | "SOCKS"
  | "MULLVAD"
  | "WINDSCRIBE"
  | "PSIPHON"
  | "LANTERN"
  | "URNETWORK"
  | "NONE";

export interface OpenCodeInfiniteStatus {
  readonly ok: boolean;
  readonly mode: string;
  readonly active: string;
  readonly ip: string;
  readonly rotating: boolean;
  readonly recovering: boolean;
  readonly gate: string;
  readonly controlProtocol: number;
}

export interface OpenCodeInfiniteOptions {
  readonly [key: string]: unknown;
}

export interface OpenCodeInfiniteActionResult {
  readonly ok: boolean;
  readonly message?: string;
  readonly mode?: string;
  readonly ip?: string;
  readonly proxy?: string;
}

export function openCodeInfiniteStateDirectory(
  env: Readonly<Record<string, string | undefined>> = process.env,
  platform: NodeJS.Platform = process.platform,
): string {
  if (env.INFINITE_STATE_DIR) return env.INFINITE_STATE_DIR;
  if (platform === "win32") return join(env.APPDATA || ".", "opencode-infinite-plugin");
  const configHome = env.XDG_CONFIG_HOME || (env.HOME ? join(env.HOME, ".config") : ".");
  return join(configHome, "opencode-infinite-plugin");
}

export function openCodeInfiniteTokenPath(
  env: Readonly<Record<string, string | undefined>> = process.env,
  platform: NodeJS.Platform = process.platform,
): string {
  return join(openCodeInfiniteStateDirectory(env, platform), "control.token");
}

function isLoopbackHostname(hostname: string): boolean {
  const host = hostname.replace(/^\[|\]$/gu, "").toLowerCase();
  return host === "localhost" || host === "::1" || host === "127.0.0.1";
}

function controlUrl(value = DEFAULT_CONTROL_URL): URL {
  const url = new URL(value);
  if (url.protocol !== "http:" || !isLoopbackHostname(url.hostname) || url.username || url.password) {
    throw new Error("OpenCode Infinite control URL must be an unauthenticated HTTP loopback URL.");
  }
  return url;
}

export function openCodeInfiniteProviderEnvironment(
  provider: string,
  env: Readonly<Record<string, string | undefined>> = process.env,
  platform: NodeJS.Platform = process.platform,
): Record<string, string> {
  return provider === "opencode" ? openCodeInfiniteProxyEnvironment(env, platform) : {};
}

export function openCodeInfiniteProxyEnvironment(
  env: Readonly<Record<string, string | undefined>> = process.env,
  platform: NodeJS.Platform = process.platform,
): Record<string, string> {
  if (env.OPENBOT_OPENCODE_INFINITE_PROXY !== "1") return {};
  const proxyUrl = "http://127.0.0.1:18120";
  const proxyEnvironment: Record<string, unknown> = {
    HTTP_PROXY: proxyUrl,
    HTTPS_PROXY: proxyUrl,
    ALL_PROXY: proxyUrl,
  };
  if (platform !== "win32") {
    proxyEnvironment.http_proxy = proxyUrl;
    proxyEnvironment.https_proxy = proxyUrl;
    proxyEnvironment.all_proxy = proxyUrl;
  }
  return filterOpenCodeInfiniteProxyEnvironment(proxyEnvironment, env);
}

export function filterOpenCodeInfiniteProxyEnvironment(
  source: Readonly<Record<string, unknown>>,
  inherited: Readonly<Record<string, string | undefined>> = {},
): Record<string, string> {
  const result: Record<string, string> = {};
  for (const [name, value] of Object.entries(source)) {
    if (!PROXY_ENV_NAMES.has(name) || typeof value !== "string" || value.trim() === "") continue;
    result[name] = value.trim();
  }

  const noProxy = new Set<string>();
  for (const value of [inherited.NO_PROXY, inherited.no_proxy, result.NO_PROXY, result.no_proxy]) {
    for (const entry of (value ?? "").split(",")) {
      const trimmed = entry.trim();
      if (trimmed) noProxy.add(trimmed);
    }
  }
  for (const host of LOCAL_NO_PROXY) noProxy.add(host);

  const merged = [...noProxy].join(",");
  result.NO_PROXY = merged;
  result.no_proxy = merged;
  return result;
}

export class OpenCodeInfiniteClient {
  readonly #baseUrl: URL;
  readonly #tokenPath: string;

  constructor(options: { readonly tokenPath?: string; readonly controlUrl?: string } = {}) {
    this.#baseUrl = controlUrl(options.controlUrl);
    this.#tokenPath = options.tokenPath ?? openCodeInfiniteTokenPath();
  }

  async #request<T>(
    path: string,
    method: "GET" | "POST" = "GET",
    body?: unknown,
  ): Promise<T> {
    const token = (await readFile(this.#tokenPath, "utf8")).trim();
    if (!/^[0-9a-f]{64}$/u.test(token)) {
      throw new Error("OpenCode Infinite control token is missing or malformed.");
    }

    const url = new URL(path, this.#baseUrl);
    if (url.origin !== this.#baseUrl.origin || !url.pathname.startsWith("/")) {
      throw new Error("Invalid OpenCode Infinite API path.");
    }
    let response: Response;
    try {
      response = await fetch(url, {
        method,
        headers: {
          authorization: `Bearer ${token}`,
          accept: "application/json",
          ...(body === undefined ? {} : { "content-type": "application/json" }),
        },
        ...(body === undefined ? {} : { body: JSON.stringify(body) }),
        redirect: "error",
        signal: AbortSignal.timeout(5_000),
      });
    } catch (error) {
      if (error instanceof Error && error.name === "TimeoutError") {
        throw new Error(`OpenCode Infinite API request timed out for ${path}.`);
      }
      throw error;
    }
    if (!response.ok) {
      throw new Error(`OpenCode Infinite API returned HTTP ${response.status} for ${path}.`);
    }

    let payload: unknown;
    try {
      payload = await response.json();
    } catch {
      throw new Error(`OpenCode Infinite API returned invalid JSON for ${path}.`);
    }
    if (payload === null || typeof payload !== "object" || Array.isArray(payload)) {
      throw new Error(`OpenCode Infinite API returned an unexpected response for ${path}.`);
    }
    return payload as T;
  }

  getStatus(): Promise<OpenCodeInfiniteStatus> {
    return this.#request("/status");
  }

  getOptions(): Promise<OpenCodeInfiniteOptions> {
    return this.#request("/options");
  }

  updateOptions(options: OpenCodeInfiniteOptions): Promise<OpenCodeInfiniteOptions> {
    return this.#request("/options", "POST", options);
  }

  async isHealthy(): Promise<boolean> {
    try {
      const status = await this.getStatus();
      return status.ok === true && status.controlProtocol === 2;
    } catch {
      return false;
    }
  }

  clearBurned(): Promise<OpenCodeInfiniteActionResult> {
    return this.#request("/clear-burned", "POST");
  }

  checkIp(): Promise<OpenCodeInfiniteActionResult> {
    return this.#request("/check-ip", "POST");
  }

  setAutoRoute(enabled: boolean): Promise<OpenCodeInfiniteActionResult> {
    return this.#request(`/auto-route?on=${enabled ? "1" : "0"}`, "POST");
  }

  setMode(mode: OpenCodeInfiniteMode): Promise<OpenCodeInfiniteActionResult> {
    return this.#request(`/mode?mode=${encodeURIComponent(mode)}`, "POST");
  }

  rotate(): Promise<OpenCodeInfiniteActionResult> {
    return this.#request("/new-ip", "POST");
  }

  async getProxyEnvironment(
    inherited: Readonly<Record<string, string | undefined>> = process.env,
  ): Promise<Record<string, string>> {
    const serviceEnvironment = await this.#request<Record<string, unknown>>("/env");
    return filterOpenCodeInfiniteProxyEnvironment(serviceEnvironment, inherited);
  }
}
