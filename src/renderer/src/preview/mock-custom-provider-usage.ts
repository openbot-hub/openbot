import {
  type CustomProviderSummary,
  type CustomProvidersDesktopApi,
  type CustomProviderUsage,
  type CustomProviderUsageReadout,
  customProviderUsageAmountsOf,
  type SaveCustomProviderUsageInput,
  sameCustomProviderOrigin,
} from "@openbot/contracts/ipc";
import { sourceText } from "@openbot/i18n/source";

const CREDITS_ANSWER = [
  { path: "data.total_credits", value: 120 },
  { path: "data.total_usage", value: 37.42 },
];

export function createMockCustomProviderUsage(options: {
  providers: () => readonly CustomProviderSummary[];
  changed: (providers: CustomProviderSummary[], readings: CustomProviderUsage[]) => void;
}): Pick<CustomProvidersDesktopApi, "saveUsage" | "removeUsage" | "testUsage" | "refreshUsage"> {
  const apply = (id: string, usageReadout: CustomProviderUsageReadout | null) => {
    const providers = options
      .providers()
      .map((provider) => (provider.id === id ? { ...provider, usageReadout } : provider));
    options.changed(providers, providers.flatMap(mockReading));
    return structuredClone(providers);
  };
  const check = ({ id, url, usesProviderKey }: SaveCustomProviderUsageInput) => {
    const provider = options.providers().find((candidate) => candidate.id === id);
    if (!provider) throw new Error(sourceText("error.provider.endpointNotSaved"));
    if (usesProviderKey && !sameCustomProviderOrigin(provider.baseUrl, url))
      throw new Error(sourceText("error.provider.usageKeyOtherServer"));
  };
  return {
    saveUsage: async (input) => {
      check(input);
      const { id, headers, ...readout } = input;
      return apply(id, { ...readout, headerNames: headers.map((header) => header.name) });
    },
    removeUsage: async ({ id }) => apply(id, null),
    testUsage: async (input) => {
      check(input);
      return { amounts: mockAmounts(input), fields: structuredClone(CREDITS_ANSWER) };
    },
    refreshUsage: async () => ({ failed: false }),
  };
}

function mockAmounts(readout: Pick<CustomProviderUsageReadout, "paths" | "divideBy">) {
  return customProviderUsageAmountsOf(
    readout,
    (path) => CREDITS_ANSWER.find((field) => field.path === path)?.value ?? null,
  );
}

function mockReading({ id, name, usageReadout }: CustomProviderSummary): CustomProviderUsage[] {
  if (!usageReadout) return [];
  const amounts = mockAmounts(usageReadout);
  const empty = Object.values(amounts).every((amount) => amount === null);
  return [
    {
      id,
      name: usageReadout.label ?? name,
      unit: usageReadout.unit,
      ...amounts,
      ...(empty ? { readFailed: true as const } : {}),
    },
  ];
}
