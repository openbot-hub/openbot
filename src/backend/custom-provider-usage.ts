import type {
  AccountUsageReadFailedCause,
  CustomProviderHarness,
  CustomProviderHeader,
  CustomProviderUsageField,
  CustomProviderUsagePaths,
  CustomProviderUsageTest,
} from "@openbot/contracts/ipc";
import {
  CUSTOM_PROVIDER_USAGE_LIMITS,
  customProviderUsageAmountsOf,
  customProviderUsagePathSteps,
  isCustomProviderUsagePath,
} from "@openbot/contracts/ipc";
import { isDynamicRecord, isString } from "@openbot/contracts/runtime-values";
import { serverAddressHost } from "@openbot/contracts/voice-server";
import { sourceText } from "@openbot/i18n/source";
import { Effect, Schema } from "effect";
import { readLimitedBody } from "./limited-body";
import { withUsageFetch } from "./usage-fetch";

const REQUEST_TIMEOUT_MS = 10_000;
const ANSWER_BODY_LIMIT = 1024 * 1024;
const LISTED_ARRAY_ITEMS = 3;
const LISTED_VALUES = 2_000;
const NUMBER_TEXT = /^[+-]?(?:\d+(?:\.\d*)?|\.\d+)(?:e[+-]?\d+)?$/iu;

export interface CustomProviderUsageSource {
  readonly id: string;
  readonly name: string;
  readonly harness: CustomProviderHarness;
  readonly url: string;
  readonly headers: readonly CustomProviderHeader[] | null;
  readonly unit: string | null;
  readonly divideBy: number;
  readonly paths: CustomProviderUsagePaths;
}

const FAILED_REASONS = [
  "connection",
  "timeout",
  "refused",
  "rateLimited",
  "status",
  "redirect",
  "tooLarge",
  "invalid",
  "invalidHeader",
  "keyOtherServer",
] as const;
type FailedReason = (typeof FAILED_REASONS)[number];

export class CustomProviderUsageFailed extends Schema.TaggedError<CustomProviderUsageFailed>()(
  "CustomProviderUsageFailed",
  { message: Schema.String, reason: Schema.Literals(FAILED_REASONS) },
) {}

const FAILED_CAUSE: Readonly<Partial<Record<FailedReason, AccountUsageReadFailedCause>>> = {
  connection: "connection",
  timeout: "connection",
  refused: "refused",
  rateLimited: "rateLimited",
};

export function customProviderUsageFailedCause(
  error: CustomProviderUsageFailed,
): AccountUsageReadFailedCause | undefined {
  return FAILED_CAUSE[error.reason];
}

const failed = (reason: FailedReason, message: string) => new CustomProviderUsageFailed({ reason, message });

export const readCustomProviderUsage = Effect.fn("CustomProviderUsage.read")(function* (
  source: CustomProviderUsageSource,
): Effect.fn.Return<CustomProviderUsageTest, CustomProviderUsageFailed> {
  const saved = source.headers;
  if (saved === null) return yield* failed("keyOtherServer", sourceText("error.provider.usageKeyOtherServer"));
  const host = serverAddressHost(source.url);
  const headers = yield* Effect.try({
    try: () => requestHeaders(saved),
    catch: () => failed("invalidHeader", sourceText("error.provider.headerValueCharacter")),
  });
  const unreachable = () => failed("connection", sourceText("error.provider.discoveryUnreachable", { host }));
  const answer = yield* withUsageFetch(source.url, (fetch) =>
    Effect.gen(function* () {
      const response = yield* Effect.tryPromise({
        try: (signal) => fetch({ headers, redirect: "manual", signal }),
        catch: unreachable,
      });
      const failure = statusFailure(response.status, host);
      if (failure) return yield* failure;
      return yield* readLimitedBody(response, ANSWER_BODY_LIMIT, (reason) =>
        reason === "too-large"
          ? failed("tooLarge", sourceText("error.provider.usageTooLarge", { host }))
          : unreachable(),
      );
    }),
  ).pipe(
    Effect.timeoutOrElse({
      duration: REQUEST_TIMEOUT_MS,
      orElse: () => Effect.fail(failed("timeout", sourceText("error.provider.discoveryTimeout", { host }))),
    }),
  );
  const body = yield* Effect.try({
    try: (): unknown => JSON.parse(answer.toString("utf8")),
    catch: () => failed("invalid", sourceText("error.provider.usageInvalid", { host })),
  });
  return customProviderUsageOfAnswer(source, body);
});

function requestHeaders(saved: readonly CustomProviderHeader[]): Record<string, string> {
  const headers = new Headers({ Accept: "application/json" });
  for (const { name, value } of saved) headers.set(name, value);
  return Object.fromEntries(headers);
}

function statusFailure(status: number, host: string): CustomProviderUsageFailed | null {
  if (status >= 200 && status < 300) return null;
  if (status >= 300 && status < 400)
    return failed("redirect", sourceText("error.provider.discoveryRedirect", { host }));
  if (status === 401 || status === 403)
    return failed("refused", sourceText("error.provider.discoveryRefused", { host }));
  return failed(
    status === 429 ? "rateLimited" : "status",
    sourceText("error.provider.discoveryHttp", { host, status: String(status) }),
  );
}

export function customProviderUsageOfAnswer(
  source: Pick<CustomProviderUsageSource, "paths" | "divideBy">,
  body: unknown,
): CustomProviderUsageTest {
  return {
    amounts: customProviderUsageAmountsOf(source, (path) => fieldNumber(body, path)),
    fields: numberFields(body),
  };
}

function numberOf(value: unknown): number | null {
  const number = isString(value) && NUMBER_TEXT.test(value.trim()) ? Number(value) : value;
  return typeof number === "number" && Number.isFinite(number) ? number : null;
}

function fieldNumber(body: unknown, path: string): number | null {
  let value = body;
  for (const step of customProviderUsagePathSteps(path)) {
    if (Array.isArray(value)) value = /^\d+$/u.test(step) ? value[Number(step)] : undefined;
    else value = isDynamicRecord(value) && Object.hasOwn(value, step) ? value[step] : undefined;
  }
  return numberOf(value);
}

function numberFields(body: unknown): CustomProviderUsageField[] {
  const found: CustomProviderUsageField[] = [];
  const waiting: { path: string; value: unknown }[] = [{ path: "", value: body }];
  for (let index = 0; index < waiting.length && index < LISTED_VALUES; index += 1) {
    const item = waiting[index];
    if (!item) break;
    const { path, value } = item;
    const number = numberOf(value);
    if (number !== null && isCustomProviderUsagePath(path)) found.push({ path, value: number });
    if (found.length >= CUSTOM_PROVIDER_USAGE_LIMITS.fields) break;
    if (Array.isArray(value))
      waiting.push(...value.slice(0, LISTED_ARRAY_ITEMS).map((next, at) => ({ path: `${path}[${at}]`, value: next })));
    else if (isDynamicRecord(value))
      for (const [key, next] of Object.entries(value))
        if (isCustomProviderUsagePath(key) && !/[.[\]]/u.test(key))
          waiting.push({ path: path ? `${path}.${key}` : key, value: next });
  }
  return found;
}
