import type { CustomProviderSummary } from "@openbot/contracts/ipc";
import { CustomProviderUsageDialog } from "@openbot/ui/features/custom-providers/CustomProviderUsageDialog";
import { fn } from "storybook/test";
import type { Meta, StoryObj } from "storybook-solidjs-vite";
import { createMockCustomProviderUsage } from "../src/preview/mock-custom-provider-usage";

const PROVIDER: CustomProviderSummary = {
  id: "credits-endpoint",
  name: "Credits endpoint",
  baseUrl: "https://api.example.com/v1",
  hasApiKey: true,
  headerNames: [],
  models: [{ id: "story-model", name: "Story model" }],
  usageReadout: null,
};

function UsageDialogStory(props: { provider?: Partial<CustomProviderSummary> }) {
  const provider = { ...PROVIDER, ...props.provider };
  const calls = createMockCustomProviderUsage({ providers: () => [provider], changed: fn() });
  return (
    <CustomProviderUsageDialog
      provider={provider}
      usage={{
        readings: [],
        onSave: async (input) => void (await calls.saveUsage(input)),
        onRemove: async (id) => void (await calls.removeUsage({ id })),
        onTest: (input) => calls.testUsage(input),
      }}
      onClose={fn()}
    />
  );
}

const meta = {
  title: "Conversation/CustomProviderUsageDialog",
  component: UsageDialogStory,
  parameters: { layout: "fullscreen", a11y: { test: "error" } },
} satisfies Meta<typeof UsageDialogStory>;

export default meta;
type Story = StoryObj<typeof meta>;

export const NewReadout: Story = {};

export const SavedReadout: Story = {
  args: {
    provider: {
      usageReadout: {
        url: "https://api.example.com/api/v1/credits",
        label: null,
        unit: "USD",
        divideBy: 1,
        usesProviderKey: true,
        headerNames: [],
        paths: { remaining: null, used: "data.total_usage", total: "data.total_credits" },
      },
    },
  },
};

export const WithoutSavedKey: Story = {
  args: { provider: { hasApiKey: false, baseUrl: "http://127.0.0.1:8790/v1" } },
};
