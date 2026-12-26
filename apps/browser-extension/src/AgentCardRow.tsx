import { type ChatLink, createWebAppChatUrl } from "@openbot/contracts/chat-links";
import { Button } from "@openbot/ui";
import { CONNECTOR_LISTINGS } from "@openbot/ui/features/connectors/connector-catalog";
import { isConnectorId } from "@openbot/ui/features/connectors/connectors";
import { useText } from "@openbot/ui/text";
import { createEffect, createSignal, Show } from "solid-js";
import { WEB_URL } from "./account";
import { type AgentCard, catalogAppName } from "./agent-cards";

export function AgentCardRow(props: { card: AgentCard; chat: ChatLink | null; onOpenLink: (url: string) => void }) {
  const { t } = useText();
  const [catalogName, setCatalogName] = createSignal<string | null>(null);
  const appId = () => (props.card.kind === "app" ? props.card.appId : null);
  createEffect(appId, (id) => {
    if (id !== null && !isConnectorId(id)) void catalogAppName(id).then(setCatalogName);
  });
  const appName = (id: string) => (isConnectorId(id) ? t(CONNECTOR_LISTINGS[id].title) : (catalogName() ?? id));
  const title = () => {
    const card = props.card;
    if (card.kind === "app") return t("extension.card.app", { name: appName(card.appId) });
    if (card.kind === "skill") return t("extension.card.skill", { name: card.name });
    return t(card.kind === "signIn" ? "extension.card.signIn" : "extension.card.setting");
  };
  const url = () => {
    const web = new URL("/app", WEB_URL);
    return props.chat ? createWebAppChatUrl(props.chat, web.origin) : web.href;
  };
  return (
    <div class="ch-card">
      <div class="ch-card-text">
        <span dir="auto">{title()}</span>
        <Show when={!props.chat}>
          <span class="ch-card-hint">{t("extension.card.channelHint")}</span>
        </Show>
      </div>
      <Button variant="secondary" size="sm" onClick={() => props.onOpenLink(url())}>
        {t("extension.card.open")}
      </Button>
    </div>
  );
}
