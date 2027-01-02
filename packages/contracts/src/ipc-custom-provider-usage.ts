import { INPUT_LIMITS } from "./input-limits";
import { isBoundedString, isFiniteNumber } from "./ipc-bounded-values";
import { isDynamicRecord, parseHttpUrl } from "./runtime-values";

export const CUSTOM_PROVIDER_USAGE_LIMITS = {
  url: 2_048,
  label: INPUT_LIMITS.agentName,
  unit: 16,
  path: 200,
  headers: 8,
  divideByMax: 1_000_000_000_000,
  readings: 256,
  fields: 40,
} as const;

export const CUSTOM_PROVIDER_USAGE_AMOUNTS = ["remaining", "used", "total"] as const;
export type CustomProviderUsageAmount = (typeof CUSTOM_PROVIDER_USAGE_AMOUNTS)[number];
export type CustomProviderUsageAmounts = Record<CustomProviderUsageAmount, number | null>;
export type CustomProviderUsagePaths = Record<CustomProviderUsageAmount, string | null>;

export interface CustomProviderUsageField {
  path: string;
  value: number;
}

export interface CustomProviderUsageTest {
  amounts: CustomProviderUsageAmounts;
  fields: CustomProviderUsageField[];
}

export function customProviderUsageAmountsOf(
  { paths, divideBy }: { paths: CustomProviderUsagePaths; divideBy: number },
  numberAt: (path: string) => number | null,
): CustomProviderUsageAmounts {
  const finite = (value: number) => (Number.isFinite(value) ? value : null);
  const read = (amount: CustomProviderUsageAmount) => {
    const path = paths[amount];
    const value = path === null ? null : numberAt(path);
    return value === null ? null : finite(value / divideBy);
  };
  const used = read("used");
  const total = read("total");
  const left = paths.remaining === null && used !== null && total !== null ? finite(total - used) : read("remaining");
  return { remaining: left, used, total };
}

export function isCustomProviderUsageUrl(value: unknown): value is string {
  const url = isBoundedString(value, CUSTOM_PROVIDER_USAGE_LIMITS.url) ? parseHttpUrl(value) : null;
  return url !== null && !url.username && !url.password;
}

const USAGE_PATH_PATTERN = /^(?:[^.[\]]+|\[\d+\])(?:\.[^.[\]]+|\[\d+\])*$/u;

export function isCustomProviderUsagePath(value: unknown): value is string {
  return isBoundedString(value, CUSTOM_PROVIDER_USAGE_LIMITS.path) && USAGE_PATH_PATTERN.test(value);
}

export function customProviderUsagePathSteps(path: string): string[] {
  return path
    .replaceAll(/\[(\d+)\]/gu, ".$1")
    .replace(/^\./u, "")
    .split(".");
}

export function isCustomProviderUsageDivisor(value: unknown): value is number {
  return isFiniteNumber(value) && value > 0 && value <= CUSTOM_PROVIDER_USAGE_LIMITS.divideByMax;
}

export function isCustomProviderUsagePaths(value: unknown): value is CustomProviderUsagePaths {
  return (
    isDynamicRecord(value) &&
    CUSTOM_PROVIDER_USAGE_AMOUNTS.every((amount) => value[amount] === null || isCustomProviderUsagePath(value[amount]))
  );
}

export function isCustomProviderUsageAmounts(value: unknown): value is CustomProviderUsageAmounts {
  return (
    isDynamicRecord(value) &&
    CUSTOM_PROVIDER_USAGE_AMOUNTS.every((amount) => value[amount] === null || isFiniteNumber(value[amount]))
  );
}

export function decodeCustomProviderUsageTest(value: unknown): CustomProviderUsageTest {
  if (
    !isDynamicRecord(value) ||
    !isCustomProviderUsageAmounts(value.amounts) ||
    !Array.isArray(value.fields) ||
    !value.fields.every(isUsageField)
  )
    throw new Error("Invalid custom provider usage test.");
  return { amounts: value.amounts, fields: value.fields };
}

function isUsageField(value: unknown): value is CustomProviderUsageField {
  return isDynamicRecord(value) && isCustomProviderUsagePath(value.path) && isFiniteNumber(value.value);
}
