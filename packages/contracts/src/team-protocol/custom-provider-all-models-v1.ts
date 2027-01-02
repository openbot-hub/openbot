import { CUSTOM_PROVIDER_USAGE_LIMITS } from "../ipc-custom-provider-usage";
import { boolean, fields, finite, list, nullable, string } from "./admin-wire";
import { customProviderModelSettingsCodecs, customProviderSummaryWire } from "./custom-provider-model-settings-v1";

export const CUSTOM_PROVIDER_ALL_MODELS_CAPABILITY = "custom-provider-all-models-v1";

export const CUSTOM_PROVIDER_ALL_MODELS_ROUTES = {
  customList: "/v1/admin/providers/custom-all-models/list",
  customSave: "/v1/admin/providers/custom-all-models/save",
  customDelete: "/v1/admin/providers/custom-all-models/delete",
  customUpdate: "/v1/admin/providers/custom-all-models/update",
} as const;

const limits = CUSTOM_PROVIDER_USAGE_LIMITS;
const path = nullable(string(limits.path));

export const customProviderUsageFields = {
  url: string(limits.url),
  label: nullable(string(limits.label)),
  unit: nullable(string(limits.unit)),
  divideBy: finite,
  usesProviderKey: boolean,
  paths: fields({ remaining: path, used: path, total: path }),
};

export const customProviderAllModelsSummary = customProviderSummaryWire(1_024, {
  usageReadout: nullable(fields({ ...customProviderUsageFields, headerNames: list(string(128), limits.headers) })),
});

export const CUSTOM_PROVIDER_ALL_MODELS_CODECS = customProviderModelSettingsCodecs(
  CUSTOM_PROVIDER_ALL_MODELS_ROUTES,
  customProviderAllModelsSummary,
);
