import type { SentMessageStats } from "@openbot/contracts/ipc";
import { Option, Schema } from "effect";
import { createSignal, onSettled } from "solid-js";
import { readStored, writeStored } from "../../stored-value";

const DAY_MS = 24 * 60 * 60 * 1000;

export const FIRST_PROMO_MIN_AGE_MS = DAY_MS;
export const FIRST_PROMO_MIN_MESSAGES = 5;
export const PROMO_COOLDOWN_MS = 3 * DAY_MS;

export const SIDEBAR_PROMO_STATE_KEY = "openbot:sidebar-promo-state:v1";
export const SIDEBAR_PROMO_DISMISSED_PREFIX = "openbot:sidebar-promo-dismissed:";

export const SIDEBAR_PROMO_DISMISSED_KEYS = {
  "chrome-extension": "openbot:chrome-extension-card-dismissed",
  "mobile-app": "openbot:mobile-app-card-dismissed",
  community: "openbot:community-card-dismissed",
} as const;

export type SidebarPromoKind = "priority" | "evergreen";

export interface SidebarPromoRule {
  id: string;
  kind: SidebarPromoKind;
  eligible: boolean;
  dismissStorageKey?: string | undefined;
  minAgeMs?: number | undefined;
  minMessages?: number | undefined;
  cooldownMs?: number | undefined;
}

const SidebarPromoStateSchema = Schema.Struct({
  firstSentAt: Schema.NullOr(Schema.Finite),
  sentCount: Schema.Finite,
  lastDismissedAt: Schema.NullOr(Schema.Finite),
});

export type SidebarPromoState = Schema.Schema.Type<typeof SidebarPromoStateSchema>;

const decodeState = Schema.decodeUnknownOption(Schema.fromJsonString(SidebarPromoStateSchema));

export const EMPTY_SIDEBAR_PROMO_STATE: SidebarPromoState = {
  firstSentAt: null,
  sentCount: 0,
  lastDismissedAt: null,
};

const [stateVersion, setStateVersion] = createSignal(0);

function notifyStateChanged(): void {
  setStateVersion((version) => version + 1);
}

export function promoDismissStorageKey(rule: Pick<SidebarPromoRule, "id" | "dismissStorageKey">): string {
  return rule.dismissStorageKey ?? `${SIDEBAR_PROMO_DISMISSED_PREFIX}${rule.id}`;
}

export function readSidebarPromoState(): SidebarPromoState {
  const saved = readStored(SIDEBAR_PROMO_STATE_KEY);
  return saved === null
    ? EMPTY_SIDEBAR_PROMO_STATE
    : Option.getOrElse(decodeState(saved), () => EMPTY_SIDEBAR_PROMO_STATE);
}

function writeSidebarPromoState(state: SidebarPromoState): void {
  writeStored(SIDEBAR_PROMO_STATE_KEY, JSON.stringify(state));
  notifyStateChanged();
}

export function readDismissedPromoIds(
  rules: readonly Pick<SidebarPromoRule, "id" | "kind" | "dismissStorageKey">[],
): ReadonlySet<string> {
  const dismissed = new Set<string>();
  for (const rule of rules) {
    if (rule.kind === "evergreen" && readStored(promoDismissStorageKey(rule)) === "true") {
      dismissed.add(rule.id);
    }
  }
  return dismissed;
}

export function mergeSentMessageStats(
  state: SidebarPromoState,
  stats: SentMessageStats | null,
  now: number,
): SidebarPromoState {
  if (!stats) return state;
  const parsedFirst = stats.firstSentAt ? Date.parse(stats.firstSentAt) : Number.NaN;
  const validFirst = Number.isFinite(parsedFirst) && parsedFirst >= 0 && parsedFirst <= now ? parsedFirst : null;
  const firstSentAt =
    validFirst !== null && state.firstSentAt !== null
      ? Math.min(validFirst, state.firstSentAt)
      : (validFirst ?? state.firstSentAt);
  const sentCount = Math.max(state.sentCount, Math.max(0, stats.sentCount));
  if (firstSentAt === state.firstSentAt && sentCount === state.sentCount) return state;
  return { ...state, firstSentAt, sentCount };
}

export function evergreenPromoDue(
  state: SidebarPromoState,
  now: number,
  thresholds?: Pick<SidebarPromoRule, "minAgeMs" | "minMessages" | "cooldownMs">,
): boolean {
  const minAgeMs = thresholds?.minAgeMs ?? FIRST_PROMO_MIN_AGE_MS;
  const minMessages = thresholds?.minMessages ?? FIRST_PROMO_MIN_MESSAGES;
  const cooldownMs = thresholds?.cooldownMs ?? PROMO_COOLDOWN_MS;
  if (state.firstSentAt === null) return false;
  if (state.sentCount < minMessages) return false;
  if (now - state.firstSentAt < minAgeMs) return false;
  if (state.lastDismissedAt !== null && now - state.lastDismissedAt < cooldownMs) return false;
  return true;
}

export function selectActiveSidebarPromo(input: {
  rules: readonly SidebarPromoRule[];
  state: SidebarPromoState;
  dismissed: ReadonlySet<string>;
  now: number;
}): string | null {
  for (const rule of input.rules) {
    if (rule.kind === "priority" && rule.eligible) return rule.id;
  }
  for (const rule of input.rules) {
    if (rule.kind !== "evergreen" || !rule.eligible || input.dismissed.has(rule.id)) continue;
    if (evergreenPromoDue(input.state, input.now, rule)) return rule.id;
  }
  return null;
}

export function noteSidebarPromoMessageSent(now: number = Date.now()): void {
  const current = readSidebarPromoState();
  writeSidebarPromoState({
    ...current,
    firstSentAt: current.firstSentAt ?? now,
    sentCount: current.sentCount + 1,
  });
}

function isPromoStorageKey(key: string, watchedKeys: ReadonlySet<string>): boolean {
  return key === SIDEBAR_PROMO_STATE_KEY || key.startsWith(SIDEBAR_PROMO_DISMISSED_PREFIX) || watchedKeys.has(key);
}

export function createSidebarPromoSchedule(options?: {
  readStats?: (() => Promise<SentMessageStats | null>) | undefined;
  watchedDismissKeys?: readonly string[] | undefined;
  now?: (() => number) | undefined;
}) {
  const now = options?.now ?? Date.now;
  const watchedKeys = new Set<string>([
    ...Object.values(SIDEBAR_PROMO_DISMISSED_KEYS),
    ...(options?.watchedDismissKeys ?? []),
  ]);
  let statsSynced = false;

  onSettled(() => {
    const onStorage = (event: StorageEvent) => {
      if (event.key === null || isPromoStorageKey(event.key, watchedKeys)) notifyStateChanged();
    };
    window.addEventListener("storage", onStorage);
    if (!statsSynced && options?.readStats && !evergreenPromoDue(readSidebarPromoState(), now())) {
      statsSynced = true;
      void options
        .readStats()
        .then((stats) => {
          const current = readSidebarPromoState();
          const merged = mergeSentMessageStats(current, stats, now());
          if (merged !== current) writeSidebarPromoState(merged);
        })
        .catch(() => undefined);
    }
    return () => {
      window.removeEventListener("storage", onStorage);
    };
  });

  function recordDismissTime(): void {
    const current = readSidebarPromoState();
    writeSidebarPromoState({ ...current, lastDismissedAt: now() });
  }

  return {
    activeId: (rules: readonly SidebarPromoRule[]): string | null => {
      stateVersion();
      return selectActiveSidebarPromo({
        rules,
        state: readSidebarPromoState(),
        dismissed: readDismissedPromoIds(rules),
        now: now(),
      });
    },
    dismiss: (rule: Pick<SidebarPromoRule, "id" | "kind" | "dismissStorageKey">): void => {
      if (rule.kind === "evergreen") {
        writeStored(promoDismissStorageKey(rule), "true");
      }
      recordDismissTime();
    },
    noteDismissed: recordDismissTime,
  };
}
