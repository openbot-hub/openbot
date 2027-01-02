import type { CustomProviderUsage } from "@openbot/contracts/ipc";
import {
  CUSTOM_PROVIDER_USAGE_AMOUNT_TEXT,
  customProviderUsageFigures,
} from "@openbot/team-client/custom-provider-usage";
import { Button, SlidersHorizontal } from "@openbot/ui";
import { For, Show } from "solid-js";
import { useText } from "../../text";
import { customProviderUsageText, customProviderUsageUnread } from "../custom-providers/custom-provider-usage-text";
import { RailUsageActions } from "./RailUsage";
import { createRailHoverCard, RailHoverCardPopover } from "./rail-hover-card";

interface CustomProviderUsageActions {
  onRefresh?: ((id: string) => Promise<void>) | undefined;
  onOpen: (button: HTMLElement) => void;
}

function CustomProviderUsageSection(props: CustomProviderUsageActions & { reading: CustomProviderUsage }) {
  const { t, format } = useText();
  const refresh = () => {
    const onRefresh = props.onRefresh;
    return onRefresh && (() => onRefresh(props.reading.id));
  };
  return (
    <section class="usage-rail-section">
      <div class="usage-rail-heading">
        <div class="usage-rail-provider">
          <SlidersHorizontal class="account-usage-provider-logo" aria-hidden="true" />
          <span class="usage-rail-custom-name" title={props.reading.name}>
            {props.reading.name}
          </span>
        </div>
        <RailUsageActions onRefresh={refresh()} onOpen={props.onOpen} />
      </div>
      <Show
        when={customProviderUsageUnread(props.reading, t)}
        fallback={
          <div class="usage-rail-meters">
            <For each={customProviderUsageFigures(props.reading, format)} keyed={(figure) => figure.amount}>
              {(figure) => (
                <div class="usage-rail-meter usage-rail-figure">
                  <strong>{figure().value}</strong>
                  <span>{t(CUSTOM_PROVIDER_USAGE_AMOUNT_TEXT[figure().amount])}</span>
                </div>
              )}
            </For>
          </div>
        }
      >
        {(unread) => <span class="usage-rail-unavailable">{unread()}</span>}
      </Show>
    </section>
  );
}

export function RailCustomProviderUsage(
  props: CustomProviderUsageActions & { readings: readonly CustomProviderUsage[] },
) {
  const text = useText();
  const { t } = text;
  const card = createRailHoverCard();
  const label = () => {
    const [reading, ...others] = props.readings;
    if (!reading || others.length > 0) return t("app.rail.customProviderUsage");
    if (reading.readFailed) return t("app.rail.usageUnavailable", { name: reading.name });
    return t("app.rail.usageRings", { name: reading.name, windows: customProviderUsageText(reading, text) });
  };
  return (
    <>
      <Button
        ref={card.setAnchor}
        variant="ghost"
        type="button"
        class="window-rail-button window-rail-usage"
        aria-label={label()}
        aria-haspopup="dialog"
        aria-expanded={card.open() ? "true" : "false"}
        onPointerEnter={card.enter}
        onPointerLeave={card.leave}
        onClick={card.press}
      >
        <SlidersHorizontal class="window-rail-custom-usage-logo" aria-hidden="true" />
      </Button>
      <RailHoverCardPopover card={card} class="usage-rail-panel" title={t("account.usage.title")}>
        <For each={props.readings} keyed={(reading) => reading.id}>
          {(reading) => (
            <CustomProviderUsageSection
              reading={reading()}
              onRefresh={props.onRefresh}
              onOpen={(button) => {
                card.close();
                props.onOpen(card.anchor() ?? button);
              }}
            />
          )}
        </For>
      </RailHoverCardPopover>
    </>
  );
}
