import { isAccountUsageReadFailedCause, isCustomProviderUsageList } from "../ipc-agent-status";
import { CUSTOM_PROVIDER_USAGE_LIMITS } from "../ipc-custom-provider-usage";
import { isDynamicRecord } from "../runtime-values";
import {
  adminRoute,
  boolean,
  fields,
  finite,
  identifier,
  list,
  nullable,
  type OptionalRouteCodec,
  string,
} from "./admin-wire";
import { customProviderAllModelsSummary, customProviderUsageFields } from "./custom-provider-all-models-v1";
import type { TeamProtocolV8BaseJsonValue } from "./v8-base";

export const CUSTOM_PROVIDER_USAGE_ROUTES = {
  usageSave: "/v1/admin/providers/custom-usage/save",
  usageRemove: "/v1/admin/providers/custom-usage/remove",
  usageTest: "/v1/admin/providers/custom-usage/test",
  usageRefresh: "/v1/admin/providers/custom-usage/refresh",
} as const;

const limits = CUSTOM_PROVIDER_USAGE_LIMITS;
const input = fields({
  ...customProviderUsageFields,
  id: identifier,
  headers: list(fields({ name: string(128), value: nullable(string(4_096)) }), limits.headers),
});
const target = fields({ id: identifier });
const providers = list(customProviderAllModelsSummary, 256);
const amount = nullable(finite);

export const CUSTOM_PROVIDER_USAGE_CODECS: ReadonlyMap<string, OptionalRouteCodec> = new Map([
  [CUSTOM_PROVIDER_USAGE_ROUTES.usageSave, adminRoute(input, providers)],
  [CUSTOM_PROVIDER_USAGE_ROUTES.usageRemove, adminRoute(target, providers)],
  [
    CUSTOM_PROVIDER_USAGE_ROUTES.usageTest,
    adminRoute(
      input,
      fields({
        amounts: fields({ remaining: amount, used: amount, total: amount }),
        fields: list(fields({ path: string(limits.path), value: finite }), limits.fields),
      }),
    ),
  ],
  [CUSTOM_PROVIDER_USAGE_ROUTES.usageRefresh, adminRoute(target, fields({ failed: boolean }))],
]);

export type CustomProviderUsageEvent = { type: "custom-provider-usage-changed" };

export function customProviderUsageEvent(value: unknown): CustomProviderUsageEvent | null {
  if (!isDynamicRecord(value) || value.type !== "custom-provider-usage-changed") return null;
  return { type: "custom-provider-usage-changed" };
}

export function withUsageCustomProviders(
  projected: TeamProtocolV8BaseJsonValue,
  source: unknown,
  sending = false,
): TeamProtocolV8BaseJsonValue {
  if (!isDynamicRecord(projected) || !isDynamicRecord(source) || source.customProviders === undefined) return projected;
  const { customProviders } = source;
  const readings =
    Array.isArray(customProviders) &&
    customProviders.map((entry: unknown) =>
      isDynamicRecord(entry) && !isAccountUsageReadFailedCause(entry.readFailedCause)
        ? { ...entry, readFailedCause: undefined }
        : entry,
    );
  if (isCustomProviderUsageList(readings))
    return {
      ...projected,
      customProviders: readings.map(({ id, name, unit, remaining, used, total, readFailed, readFailedCause }) => ({
        id,
        name,
        unit,
        remaining,
        used,
        total,
        ...(readFailed ? { readFailed } : {}),
        ...(readFailedCause ? { readFailedCause } : {}),
      })),
    };
  if (sending) return projected;
  throw new Error("Invalid custom provider usage.");
}
