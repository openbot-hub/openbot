import { composedCustomModelId } from "@openbot/contracts/ipc";
import type { CustomProviderConfig } from "./opencode-config";
import type { OpenCodePlugin } from "./opencode-plugin";
import { OVERSIZED_REQUEST_SOURCE } from "./oversized-request";

const PLUGIN_ID = "openbot-served-window";

export function openCodeServedWindowPlugin(providers: readonly CustomProviderConfig[]): OpenCodePlugin | null {
  const windows = providers.flatMap((provider) =>
    [...(provider.servedWindows ?? [])].map(
      ([id, window]) => [composedCustomModelId(provider.id, id), window] as const,
    ),
  );
  if (windows.length === 0) return null;
  return {
    id: PLUGIN_ID,
    source: `${OVERSIZED_REQUEST_SOURCE}
const INSTRUCTIONS = /<openbot-developer-instructions>[^]*<[/]openbot-developer-instructions>/;
const windows = new Map(${JSON.stringify(windows)});
export default {
  id: ${JSON.stringify(PLUGIN_ID)},
  async setup(context) {
    const compacted = new Set();
    const windowOf = (model) => windows.get(model.providerID + "/" + model.id);
    const newestInstructions = (messages) =>
      messages
        .flatMap(({ content }) =>
          Array.isArray(content) ? content.flatMap(({ text }) => text?.match(INSTRUCTIONS)?.[0] ?? []) : [],
        )
        .at(-1) ?? "";
    const oversizedSetup = ({ model, system, messages, tools }) =>
      oversizedRequest([system.map(({ text }) => text), newestInstructions(messages), tools], windowOf(model));
    await context.session.hook("compaction", (event) => {
      if (windowOf(event.model) === undefined) return;
      const oversized = oversizedSetup(event);
      if (oversized) throw oversized;
      compacted.add(event.sessionID);
    });
    await context.session.hook("context", (event) => {
      const window = windowOf(event.model);
      if (window === undefined) return;
      const { sessionID, system, messages, tools } = event;
      const chat = messages.map(({ role, content }) => ({ role, content }));
      const oversized = oversizedRequest([system.map(({ text }) => text), chat, tools], window);
      const compactionTried = compacted.delete(sessionID);
      if (oversized && (compactionTried || oversizedSetup(event))) throw oversized;
    });
  },
};
`,
  };
}
