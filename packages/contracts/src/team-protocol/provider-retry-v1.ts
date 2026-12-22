import { adminRoute, empty, fields, identifier, type OptionalRouteCodec } from "./admin-wire";

export const PROVIDER_RETRY_CAPABILITY = "provider-retry-v1";

export const PROVIDER_RETRY_ROUTES = {
  retry: "/v1/admin/provider-retry",
} as const;

export const PROVIDER_RETRY_CODECS: ReadonlyMap<string, OptionalRouteCodec> = new Map([
  [PROVIDER_RETRY_ROUTES.retry, adminRoute(fields({ provider: identifier }), empty)],
]);
