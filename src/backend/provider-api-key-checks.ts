import { sourceText } from "@openbot/i18n/source";
import { Effect, Option, Schema } from "effect";
import { type Dispatcher, EnvHttpProxyAgent, errors, Pool, fetch as proxiedFetch } from "undici";
import { type LimitedBodyResponse, readLimitedBody } from "./limited-body";

const KEY_CHECK_TIMEOUT_MS = 15_000;
const REFUSAL_BODY_LIMIT = 16 * 1024;
const ANTHROPIC_API_URL = "https://api.anthropic.com";
const GEMINI_API_URL = "https://generativelanguage.googleapis.com";
const GEMINI_EXPLAINED_REFUSALS: ReadonlySet<number> = new Set([400, 403]);

class ProviderKeyCheckFailed extends Schema.TaggedError<ProviderKeyCheckFailed>()("ProviderKeyCheckFailed", {
  cause: Schema.Defect(),
  refusal: Schema.optional(Schema.String),
}) {}

interface KeyCheckRefusal {
  readonly ofKey: boolean;
  readonly codes?: readonly string[];
  readonly text?: string | undefined;
}

const decodeGoogleError = Schema.decodeUnknownOption(
  Schema.fromJsonString(
    Schema.Struct({
      error: Schema.Struct({
        message: Schema.optional(Schema.String),
        status: Schema.optional(Schema.String),
        details: Schema.optional(Schema.Array(Schema.Struct({ reason: Schema.optional(Schema.String) }))),
      }),
    }),
  ),
);

type ProviderVariables = Readonly<Record<string, string>>;

const LOOPBACK_HOSTS = ["localhost", "127.0.0.1", "[::1]"];

type ProxyTunnelOptions = Omit<Dispatcher.ConnectOptions, "origin">;
type ProxyTunnelCallback = (err: Error | null, data: Dispatcher.ConnectData) => void;

class SingleTryProxyTunnel extends Pool {
  override connect(options: ProxyTunnelOptions): Promise<Dispatcher.ConnectData>;
  override connect(options: ProxyTunnelOptions, callback: ProxyTunnelCallback): void;
  override connect(options: ProxyTunnelOptions, callback?: ProxyTunnelCallback) {
    if (callback) return super.connect(options, callback);
    return super.connect(options).catch(() => {
      throw new errors.RequestAbortedError("The proxy closed the tunnel.");
    });
  }
}

function proxyVariable(variables: ProviderVariables, name: string): string {
  return (
    variables[name.toLowerCase()]?.trim() ||
    variables[name]?.trim() ||
    process.env[name.toLowerCase()]?.trim() ||
    process.env[name]?.trim() ||
    ""
  );
}

function proxyAddress(value: string): string {
  if (!value) return "";
  const address = value.includes("://") ? value : `http://${value}`;
  const protocol = URL.parse(address)?.protocol;
  return protocol === "http:" || protocol === "https:" ? address : "";
}

export function proxyDispatcher(url: string, variables: ProviderVariables): EnvHttpProxyAgent | null {
  const noProxy = proxyVariable(variables, "NO_PROXY");
  if (noProxy === "*") return null;
  const protocol = URL.parse(url)?.protocol;
  const all = proxyVariable(variables, "ALL_PROXY");
  const proxy =
    protocol === "https:"
      ? proxyAddress(proxyVariable(variables, "HTTPS_PROXY") || all)
      : protocol === "http:"
        ? proxyAddress(proxyVariable(variables, "HTTP_PROXY") || all)
        : "";
  if (!proxy) return null;
  return new EnvHttpProxyAgent({
    httpProxy: protocol === "http:" ? proxy : "",
    httpsProxy: protocol === "https:" ? proxy : "",
    noProxy: [noProxy, ...LOOPBACK_HOSTS].filter(Boolean).join(","),
    clientFactory: (origin, options) => new SingleTryProxyTunnel(origin, options),
  });
}

function readAnswer(response: LimitedBodyResponse & Pick<Response, "status">, explained: ReadonlySet<number>) {
  const discard = Effect.promise(async () => {
    await response.body?.cancel().catch(() => undefined);
    return "";
  });
  const body = explained.has(response.status)
    ? readLimitedBody(response, REFUSAL_BODY_LIMIT, (reason) => reason).pipe(
        Effect.map((bytes) => bytes.toString("utf8")),
        Effect.catch(() => discard),
      )
    : discard;
  return body.pipe(Effect.map((text) => ({ status: response.status, body: text })));
}

function request(
  url: string,
  headers: Readonly<Record<string, string>>,
  variables: ProviderVariables,
  explained: ReadonlySet<number>,
) {
  return Effect.acquireUseRelease(
    Effect.sync(() => proxyDispatcher(url, variables)),
    (dispatcher) =>
      Effect.tryPromise({
        try: async (signal) => {
          const init = {
            headers: { ...headers, Accept: "application/json" },
            redirect: "error" as const,
            signal: AbortSignal.any([signal, AbortSignal.timeout(KEY_CHECK_TIMEOUT_MS)]),
          };
          return dispatcher ? await proxiedFetch(url, { ...init, dispatcher }) : await fetch(url, init);
        },
        catch: (cause) => new ProviderKeyCheckFailed({ cause }),
      }).pipe(Effect.flatMap((response) => readAnswer(response, explained))),
    (dispatcher) => (dispatcher ? Effect.tryPromise(() => dispatcher.destroy()).pipe(Effect.ignore) : Effect.void),
  );
}

const checkKey = Effect.fn("Provider.checkApiKey")(function* (
  url: string,
  headers: Readonly<Record<string, string>>,
  readRefusal: (status: number, body: string) => KeyCheckRefusal,
  variables: ProviderVariables,
  explained: ReadonlySet<number> = new Set(),
) {
  const { status, body } = yield* request(url, headers, variables, explained);
  if (status >= 200 && status < 300) return true;
  const { ofKey, codes = [], text } = readRefusal(status, body);
  if (ofKey) return false;
  return yield* new ProviderKeyCheckFailed({
    cause: new Error(`The key check answered ${["HTTP", status, ...codes].join(" ")}.`),
    refusal: text,
  });
});

function geminiRefusal(status: number, body: string, fromGateway: boolean): KeyCheckRefusal {
  if (!GEMINI_EXPLAINED_REFUSALS.has(status)) return { ofKey: status === 401 };
  const error = Option.getOrUndefined(decodeGoogleError(body))?.error;
  const message = error?.message?.trim() ?? "";
  if (!message && fromGateway) return { ofKey: true };
  const reasons = (error?.details ?? []).flatMap(({ reason }) => reason ?? []);
  return {
    ofKey: reasons.includes("API_KEY_INVALID") || /\bAPI key not valid\b/iu.test(message),
    codes: [error?.status ?? "", ...reasons].filter((code) => /^[A-Z_]+$/u.test(code)),
    text: geminiRefusalText(message),
  };
}

function geminiRefusalText(message: string): string | undefined {
  if (!message) return undefined;
  if (/\bUser location is not supported\b/iu.test(message)) return sourceText("error.provider.geminiKeyCheckLocation");
  return sourceText("error.provider.geminiKeyCheckRefused", { detail: message });
}

function baseUrl(variables: ProviderVariables, variable: string, fallback: string): string {
  return (variables[variable]?.trim() || process.env[variable]?.trim() || fallback).replace(/\/+$/u, "");
}

export function checkAnthropicApiKey(key: string, variables: ProviderVariables) {
  return checkKey(
    `${baseUrl(variables, "ANTHROPIC_BASE_URL", ANTHROPIC_API_URL)}/v1/models?limit=1`,
    { "x-api-key": key, "anthropic-version": "2023-06-01" },
    (status) => ({ ofKey: status === 401 || status === 403 }),
    variables,
  );
}

export function checkGeminiApiKey(key: string, variables: ProviderVariables) {
  const address = baseUrl(variables, "GOOGLE_GEMINI_BASE_URL", GEMINI_API_URL);
  return checkKey(
    `${address}/v1beta/models?pageSize=1`,
    { "x-goog-api-key": key },
    (status, body) => geminiRefusal(status, body, address !== GEMINI_API_URL),
    variables,
    GEMINI_EXPLAINED_REFUSALS,
  );
}
