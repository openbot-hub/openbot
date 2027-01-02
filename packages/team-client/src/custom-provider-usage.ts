import {
  CUSTOM_PROVIDER_USAGE_AMOUNTS,
  type CustomProviderHeaderInput,
  type CustomProviderSummary,
  type CustomProviderUsage,
  type CustomProviderUsageAmount,
  type CustomProviderUsageAmounts,
  type CustomProviderUsageField,
  type CustomProviderUsageTest,
  customProviderUsageAmountsOf,
  customProviderUsagePathSteps,
  isCustomProviderUsageDivisor,
  isCustomProviderUsagePath,
  isCustomProviderUsageUrl,
  type SaveCustomProviderUsageInput,
  sameCustomProviderOrigin,
} from "@openbot/contracts/ipc";
import type { AppFormat, AppTextKey } from "@openbot/i18n";

export const CUSTOM_PROVIDER_USAGE_AMOUNT_TEXT = {
  remaining: "usageReadout.amount.remaining",
  used: "usageReadout.amount.used",
  total: "usageReadout.amount.total",
} as const satisfies Record<CustomProviderUsageAmount, AppTextKey>;

const CURRENCY_CODE = /^[A-Z]{3}$/u;

export interface CustomProviderUsageFigure {
  amount: CustomProviderUsageAmount;
  value: string;
}

export function customProviderUsageFigures(
  reading: Pick<CustomProviderUsage, CustomProviderUsageAmount | "unit">,
  format: Pick<AppFormat, "number" | "percent">,
): CustomProviderUsageFigure[] {
  return CUSTOM_PROVIDER_USAGE_AMOUNTS.flatMap((amount) => {
    const value = reading[amount];
    return value === null ? [] : [{ amount, value: figureText(value, reading.unit, format) }];
  });
}

function figureText(value: number, unit: string | null, format: Pick<AppFormat, "number" | "percent">): string {
  if (unit === "%") return format.percent(value / 100, { maximumFractionDigits: 2 });
  if (unit && CURRENCY_CODE.test(unit)) return format.number(value, { style: "currency", currency: unit });
  const number = format.number(value, { maximumFractionDigits: 2 });
  return unit ? `${number} ${unit}` : number;
}

export interface CustomProviderUsageDraft {
  url: string;
  label: string;
  unit: string;
  divideBy: string;
  usesProviderKey: boolean;
  paths: Record<CustomProviderUsageAmount, string>;
}

export function savesCustomProviderSecret(provider: Pick<CustomProviderSummary, "hasApiKey" | "headerNames">): boolean {
  return provider.hasApiKey || (provider.headerNames?.length ?? 0) > 0;
}

export function customProviderUsageDraft(
  provider: Pick<CustomProviderSummary, "hasApiKey" | "headerNames" | "usageReadout">,
): CustomProviderUsageDraft {
  const readout = provider.usageReadout;
  return {
    url: readout?.url ?? "",
    label: readout?.label ?? "",
    unit: readout?.unit ?? "",
    divideBy: readout ? String(readout.divideBy) : "",
    usesProviderKey: readout?.usesProviderKey ?? savesCustomProviderSecret(provider),
    paths: {
      remaining: readout?.paths.remaining ?? "",
      used: readout?.paths.used ?? "",
      total: readout?.paths.total ?? "",
    },
  };
}

export interface CustomProviderUsageErrors {
  url?: "error.provider.usageUrlInvalid";
  usesProviderKey?: "error.provider.usageKeyOtherServer";
  divideBy?: "error.provider.usageDivideByInvalid";
  paths: Partial<
    Record<CustomProviderUsageAmount, "error.provider.usagePathInvalid" | "error.provider.usagePathRequired">
  >;
}

export function customProviderUsageErrors(
  draft: CustomProviderUsageDraft,
  provider: Pick<CustomProviderSummary, "baseUrl">,
  purpose: "test" | "save",
): CustomProviderUsageErrors {
  const errors: CustomProviderUsageErrors = { paths: {} };
  const url = draft.url.trim();
  if (!isCustomProviderUsageUrl(url)) errors.url = "error.provider.usageUrlInvalid";
  else if (draft.usesProviderKey && !sameCustomProviderOrigin(provider.baseUrl, url))
    errors.usesProviderKey = "error.provider.usageKeyOtherServer";
  if (!isCustomProviderUsageDivisor(divisorOf(draft))) errors.divideBy = "error.provider.usageDivideByInvalid";
  for (const amount of CUSTOM_PROVIDER_USAGE_AMOUNTS) {
    const path = draft.paths[amount].trim();
    if (path && !isCustomProviderUsagePath(path)) errors.paths[amount] = "error.provider.usagePathInvalid";
  }
  if (purpose === "save" && CUSTOM_PROVIDER_USAGE_AMOUNTS.every((amount) => !draft.paths[amount].trim()))
    errors.paths.remaining = "error.provider.usagePathRequired";
  return errors;
}

export function hasCustomProviderUsageError(errors: CustomProviderUsageErrors): boolean {
  return Boolean(errors.url || errors.usesProviderKey || errors.divideBy || Object.keys(errors.paths).length > 0);
}

export function customProviderUsageInput(
  id: string,
  draft: CustomProviderUsageDraft,
  headers: CustomProviderHeaderInput[],
): SaveCustomProviderUsageInput {
  const path = (amount: CustomProviderUsageAmount) => draft.paths[amount].trim() || null;
  return {
    id,
    url: draft.url.trim(),
    label: draft.label.trim() || null,
    unit: draft.unit.trim() || null,
    divideBy: divisorOf(draft),
    usesProviderKey: draft.usesProviderKey,
    headers,
    paths: { remaining: path("remaining"), used: path("used"), total: path("total") },
  };
}

export interface TestedCustomProviderUsage {
  input: SaveCustomProviderUsageInput;
  answer: CustomProviderUsageTest;
}

export interface CustomProviderUsagePreview {
  amounts: CustomProviderUsageAmounts;
  missing: readonly CustomProviderUsageAmount[];
  fields: readonly CustomProviderUsageField[];
}

export function customProviderUsagePreview(
  input: SaveCustomProviderUsageInput,
  tested: TestedCustomProviderUsage | null,
): CustomProviderUsagePreview | null {
  if (!tested || input.url !== tested.input.url || !isCustomProviderUsageDivisor(input.divideBy)) return null;
  const { amounts, fields } = tested.answer;
  const mapping = ({ paths, divideBy }: SaveCustomProviderUsageInput) => JSON.stringify([paths, divideBy]);
  if (mapping(input) === mapping(tested.input)) {
    const missing = CUSTOM_PROVIDER_USAGE_AMOUNTS.filter(
      (amount) => input.paths[amount] !== null && amounts[amount] === null,
    );
    return { amounts, missing, fields };
  }
  const place = (path: string) => customProviderUsagePathSteps(path).join(".");
  const numberAt = (path: string) => fields.find((field) => place(field.path) === place(path))?.value ?? null;
  return { amounts: customProviderUsageAmountsOf(input, numberAt), missing: [], fields };
}

function divisorOf(draft: CustomProviderUsageDraft): number {
  return Number(draft.divideBy.trim() || 1);
}
