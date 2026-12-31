import type { MobileTextKey } from "@openbot/i18n/mobile";
import { useQueryClient } from "@tanstack/react-query";
import { router } from "expo-router";
import { showFailureAlert } from "@/features/analytics/failure-reports";
import { useQueryScope } from "@/features/auth/context/mobile-session-context";
import { useLockedMutation } from "@/features/servers/model/use-locked-action";
import { useMobileWorkspaceActions } from "@/features/workspace/context/mobile-workspace-context";
import { queryKeys } from "@/features/workspace/model/query-keys";
import type { MenuAction } from "@/shared/components/menu-view";
import { haptics } from "@/shared/lib/haptics";
import { currentText, useText } from "@/shared/lib/text";
import { moveAppToFront } from "./app-order";
import { openListing } from "./open-listing";
import type { AppSwitch, YourApp } from "./your-apps";

const SWITCH_KEYS = {
  chat: { on: "mobile.server.connectors.answerMessages", off: "mobile.workflow.action.pause" },
  mcp: { on: "mobile.marketplace.yours.turnOn", off: "mobile.marketplace.yours.turnOff" },
} as const satisfies Record<AppSwitch["kind"], Record<"on" | "off", MobileTextKey>>;

export function useAppActions(serverId: string) {
  const { t } = useText();
  const { setMcpServerEnabled, setMessagingEnabled, setWhatsAppEnabled } = useMobileWorkspaceActions();
  const queryClient = useQueryClient();
  const queryScope = useQueryScope();
  const { perform } = useLockedMutation();

  async function change({ listing, appSwitch }: YourApp): Promise<void> {
    if (!appSwitch) return;
    const enabled = !appSwitch.on;
    if (appSwitch.kind === "mcp") {
      const key = queryKeys.mcpServers(queryScope, serverId);
      const servers = await setMcpServerEnabled(appSwitch.mcpServerId, enabled, serverId);
      await queryClient.cancelQueries({ queryKey: key, exact: true });
      queryClient.setQueryData(key, servers);
      return;
    }
    if (listing.source !== "connector") return;
    const { connector } = listing;
    const { workspaceId } = appSwitch;
    if (connector === "whatsapp") await setWhatsAppEnabled({ workspaceId, enabled }, serverId);
    if (connector === "slack" || connector === "discord" || connector === "telegram")
      await setMessagingEnabled({ platform: connector, workspaceId, enabled }, serverId);
    await queryClient.invalidateQueries({ queryKey: queryKeys.serverConnector(queryScope, serverId, connector) });
  }

  function toggle(app: YourApp): void {
    void perform(
      async () => {
        try {
          await change(app);
        } catch (cause) {
          const failed = currentText();
          showFailureAlert(
            cause,
            "settings",
            failed.t("mobile.server.mcp.toggleFailedTitle", { name: app.listing.name }),
            failed.errorMessage(cause, failed.t("mobile.server.mcp.actionFailed")),
          );
          throw cause;
        }
      },
      { failureSheet: true },
    );
  }

  function openServer(mcpServerId: string, signIn: boolean): void {
    router.push({
      pathname: "/server-settings/mcp-server",
      params: { serverId, mcpServerId, ...(signIn ? { signIn: "1" } : {}) },
    });
  }

  return {
    open(app: YourApp): void {
      if (app.mcpServerId) openServer(app.mcpServerId, false);
      else openListing(serverId, app.listing);
    },
    menu({ state, appSwitch }: YourApp): MenuAction[] {
      const items: MenuAction[] = [];
      if (state === "signIn") items.push({ id: "signIn", title: t("mobile.server.mcp.signIn"), image: "link" });
      if (appSwitch)
        items.push({
          id: "toggle",
          title: t(SWITCH_KEYS[appSwitch.kind][appSwitch.on ? "off" : "on"]),
          image: appSwitch.on ? "pause" : "play",
        });
      items.push({ id: "front", title: t("mobile.marketplace.yours.moveToFront"), image: "pin" });
      return items;
    },
    run(app: YourApp, id: string): void {
      if (id === "signIn" && app.mcpServerId) openServer(app.mcpServerId, true);
      if (id === "toggle") toggle(app);
      if (id === "front") {
        void haptics.selection();
        moveAppToFront(serverId, app.listing.id);
      }
    },
  };
}

export type AppActions = ReturnType<typeof useAppActions>;
