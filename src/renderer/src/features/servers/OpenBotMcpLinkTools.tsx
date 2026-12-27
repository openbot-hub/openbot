import { type McpLinkTool, type McpServerLink, mcpLinkNames } from "@openbot/contracts/openbot-mcp";
import type { AppTextKey } from "@openbot/i18n";
import {
  Checkbox,
  Item,
  ItemContent,
  ItemDescription,
  ItemGroup,
  ItemMedia,
  ItemTitle,
  SettingsSection,
} from "@openbot/ui";
import { PairFaces } from "@openbot/ui/features/servers/ServerLinks";
import { useText } from "@openbot/ui/text";
import { createSignal, For, Show } from "solid-js";
import type { LinkServer } from "./OpenBotMcpLinks";

const TOOL_LABELS = {
  channels: "server.links.toolChannels",
  channelEdit: "server.links.toolChannelEdit",
  channelPost: "server.links.toolChannelPost",
  agents: "server.links.toolAgents",
  apps: "server.links.toolApps",
} as const satisfies Record<McpLinkTool, AppTextKey>;

export function OpenBotMcpLinkTools(props: {
  links: readonly McpServerLink[];
  serverOf: (hostId: string) => LinkServer | undefined;
  tools: readonly McpLinkTool[];
  busy: boolean;
  onChange: (peerHostId: string, tool: McpLinkTool, on: boolean) => Promise<void>;
}) {
  const { t } = useText();
  const hostIds = () => props.links.flatMap((link) => (link.tools ? [link.hostId] : []));
  const linkOf = (hostId: string) => props.links.find((link) => link.hostId === hostId);
  const names = () => mcpLinkNames(props.links, (hostId) => props.serverOf(hostId)?.name);
  const from = (hostId: string) => t("server.links.tasksFrom", { name: names().get(hostId) ?? hostId });
  const [saving, setSaving] = createSignal<{ hostId: string; tool: McpLinkTool; on: boolean } | null>(null);
  const isSaving = (hostId: string, tool: McpLinkTool) => {
    const change = saving();
    return change?.hostId === hostId && change.tool === tool;
  };
  const permits = (hostId: string, tool: McpLinkTool) =>
    isSaving(hostId, tool) ? saving()?.on === true : (linkOf(hostId)?.tools?.includes(tool) ?? false);
  const allOff = (hostId: string) => props.tools.every((tool) => !permits(hostId, tool));
  async function change(input: HTMLInputElement, hostId: string, tool: McpLinkTool) {
    if (saving()) {
      input.checked = permits(hostId, tool);
      return;
    }
    const on = input.checked;
    setSaving({ hostId, tool, on });
    await props.onChange(hostId, tool, on);
    setSaving(null);
  }
  return (
    <Show when={hostIds().length > 0}>
      <SettingsSection title={t("server.links.tasksTitle")} description={t("server.links.tasksHint")}>
        <ItemGroup class="settings-modal-card">
          <For each={hostIds()}>
            {(hostId) => (
              <Item role="group" aria-label={from(hostId)}>
                <Show when={props.serverOf(hostId)}>
                  {(server) => (
                    <ItemMedia>
                      <PairFaces servers={[server()]} />
                    </ItemMedia>
                  )}
                </Show>
                <ItemContent>
                  <ItemTitle>{from(hostId)}</ItemTitle>
                  <Show when={allOff(hostId)}>
                    <ItemDescription>{t("server.links.tasksOff")}</ItemDescription>
                  </Show>
                  <div class="mcp-grant-fields">
                    <For each={props.tools}>
                      {(tool) => (
                        <label for={`mcp-link-${hostId}-${tool}`} class="mcp-grant-option">
                          <Checkbox
                            id={`mcp-link-${hostId}-${tool}`}
                            checked={permits(hostId, tool)}
                            disabled={props.busy && !isSaving(hostId, tool)}
                            aria-disabled={isSaving(hostId, tool) ? "true" : undefined}
                            onChange={(event) => void change(event.currentTarget, hostId, tool)}
                          />
                          {t(TOOL_LABELS[tool])}
                        </label>
                      )}
                    </For>
                  </div>
                </ItemContent>
              </Item>
            )}
          </For>
        </ItemGroup>
      </SettingsSection>
    </Show>
  );
}
