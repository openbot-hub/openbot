import type { AccountUsage } from "@openbot/contracts/ipc";
import type { CustomProviderUsageSettings } from "@openbot/ui/features/custom-providers/CustomProviderUsageDialog";
import type { createCustomProvidersStore } from "./stores/custom-providers-store";

export function customProviderUsageSettings(
  endpoints: ReturnType<typeof createCustomProvidersStore>,
  usage: () => AccountUsage | null,
): CustomProviderUsageSettings {
  return {
    get readings() {
      return usage()?.customProviders ?? [];
    },
    onSave: endpoints.saveCustomProviderUsage,
    onRemove: endpoints.removeCustomProviderUsage,
    onTest: endpoints.testCustomProviderUsage,
  };
}
