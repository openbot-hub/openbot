import type { MobilePlatformLogoVariant } from "@openbot/brand";
import type { ExternalDestination, SentMessageStats } from "@openbot/contracts/ipc";
import type { AgentProfile } from "@openbot/ui/data";
import { SidebarChromeExtensionCard } from "@openbot/ui/features/sidebar/SidebarChromeExtensionCard";
import { SidebarCommunityCard } from "@openbot/ui/features/sidebar/SidebarCommunityCard";
import { SidebarMobileAppCard } from "@openbot/ui/features/sidebar/SidebarMobileAppCard";
import { type SidebarPromoCard, SidebarPromoDeck } from "@openbot/ui/features/sidebar/SidebarPromoDeck";
import { WrappedPromoCard } from "@openbot/ui/features/wrapped/WrappedEntry";
import { useText } from "@openbot/ui/text";
import type { JSX } from "@solidjs/web";
import { createMemo, Show } from "solid-js";
import type { WrappedController } from "../wrapped/wrapped-controller";
import {
  createSidebarPromoSchedule,
  SIDEBAR_PROMO_DISMISSED_KEYS,
  type SidebarPromoKind,
  type SidebarPromoRule,
} from "./sidebar-promo-schedule";

export type SidebarPromoSurface = "desktop" | "web";

type PromoAgent = Pick<AgentProfile, "avatarSeed" | "avatarHue" | "avatarColor" | "avatarUrl">;
type Translate = ReturnType<typeof useText>["t"];

export interface SidebarPromoContext {
  surface: SidebarPromoSurface;
  agents: readonly PromoAgent[];
  signedIn: boolean;
  mobileConnectAvailable: boolean;
  wrapped: Pick<WrappedController, "entry" | "promoShown" | "dismissPromo" | "markPromoSeen">;
  openExternal: (destination: ExternalDestination) => void;
  openMobileInstall?: ((platform: MobilePlatformLogoVariant) => void) | undefined;
}

export interface SidebarPromoControls {
  dismiss: () => void;
  noteDismissed: () => void;
}

export interface SidebarPromoDefinition {
  id: string;
  kind: SidebarPromoKind;
  surfaces: readonly SidebarPromoSurface[];
  dismissStorageKey?: string | undefined;
  minAgeMs?: number | undefined;
  minMessages?: number | undefined;
  cooldownMs?: number | undefined;
  label: (t: Translate) => string;
  eligible: (context: SidebarPromoContext) => boolean;
  render: (context: SidebarPromoContext, controls: SidebarPromoControls) => JSX.Element;
}

export const SIDEBAR_PROMO_CATALOG: readonly SidebarPromoDefinition[] = [
  {
    id: "wrapped",
    kind: "priority",
    surfaces: ["desktop", "web"],
    label: (t) => t("wrapped.title"),
    eligible: (context) => context.wrapped.promoShown() && context.wrapped.entry() !== undefined,
    render: (context, controls) => (
      <Show when={context.wrapped.entry()}>
        {(entry) => (
          <WrappedPromoCard
            year={entry().year}
            onOpen={() => {
              controls.noteDismissed();
              entry().onOpen();
            }}
            onDismiss={() => {
              controls.noteDismissed();
              context.wrapped.dismissPromo();
            }}
            onSeen={context.wrapped.markPromoSeen}
          />
        )}
      </Show>
    ),
  },
  {
    id: "chrome-extension",
    kind: "evergreen",
    surfaces: ["desktop", "web"],
    dismissStorageKey: SIDEBAR_PROMO_DISMISSED_KEYS["chrome-extension"],
    label: (t) => t("sidebar.chromeExtension.title"),
    eligible: (context) => context.signedIn,
    render: (context, controls) => (
      <SidebarChromeExtensionCard
        agents={context.agents}
        onAdd={() => context.openExternal("chrome-extension")}
        onDismiss={controls.dismiss}
      />
    ),
  },
  {
    id: "mobile-app",
    kind: "evergreen",
    surfaces: ["desktop"],
    dismissStorageKey: SIDEBAR_PROMO_DISMISSED_KEYS["mobile-app"],
    label: (t) => t("sidebar.mobileApp.pocketTitle"),
    eligible: (context) => context.mobileConnectAvailable && context.openMobileInstall !== undefined,
    render: (context, controls) => (
      <SidebarMobileAppCard
        agents={context.agents}
        onInstall={(phone) => context.openMobileInstall?.(phone)}
        onDismiss={controls.dismiss}
      />
    ),
  },
  {
    id: "community",
    kind: "evergreen",
    surfaces: ["desktop", "web"],
    dismissStorageKey: SIDEBAR_PROMO_DISMISSED_KEYS.community,
    label: (t) => t("sidebar.community.title"),
    eligible: () => true,
    render: (context, controls) => (
      <SidebarCommunityCard
        onJoinDiscord={() => context.openExternal("discord")}
        onFollowX={() => context.openExternal("x")}
        onDismiss={controls.dismiss}
      />
    ),
  },
];

export interface SidebarPromoSlotProps extends SidebarPromoContext {
  blocked: boolean;
  readStats?: (() => Promise<SentMessageStats | null>) | undefined;
  catalog?: readonly SidebarPromoDefinition[] | undefined;
  now?: (() => number) | undefined;
}

export function SidebarPromoSlot(props: SidebarPromoSlotProps) {
  const { t } = useText();
  const catalog = () => props.catalog ?? SIDEBAR_PROMO_CATALOG;
  const watchedDismissKeys = (props.catalog ?? SIDEBAR_PROMO_CATALOG).flatMap((entry) =>
    entry.dismissStorageKey ? [entry.dismissStorageKey] : [],
  );
  const schedule = createSidebarPromoSchedule({
    readStats: props.readStats,
    watchedDismissKeys,
    now: props.now,
  });

  const deckCardFor = (entry: SidebarPromoDefinition): SidebarPromoCard => ({
    id: entry.id,
    get label() {
      return entry.label(t);
    },
    content: () =>
      entry.render(props, {
        dismiss: () => schedule.dismiss(entry),
        noteDismissed: schedule.noteDismissed,
      }),
  });

  const rules = createMemo<SidebarPromoRule[]>(() =>
    catalog()
      .filter((entry) => entry.surfaces.includes(props.surface))
      .map((entry) => ({
        id: entry.id,
        kind: entry.kind,
        eligible: entry.eligible(props),
        dismissStorageKey: entry.dismissStorageKey,
        minAgeMs: entry.minAgeMs,
        minMessages: entry.minMessages,
        cooldownMs: entry.cooldownMs,
      })),
  );

  const activeCards = createMemo<SidebarPromoCard[]>(() => {
    if (props.blocked || props.agents.length === 0) return [];
    const activeId = schedule.activeId(rules());
    if (!activeId) return [];
    const entry = catalog().find((candidate) => candidate.id === activeId);
    return entry ? [deckCardFor(entry)] : [];
  });

  return (
    <Show when={activeCards().length > 0}>
      <SidebarPromoDeck cards={activeCards()} />
    </Show>
  );
}
