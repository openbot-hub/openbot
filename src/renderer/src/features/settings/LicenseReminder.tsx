import { isOpenBillingStatus } from "@openbot/contracts/billing";
import type { LicenseDesktopApi, SentMessageStats } from "@openbot/contracts/ipc";
import type { LicenseState } from "@openbot/contracts/license";
import { dialogOpen, toast } from "@openbot/ui";
import type { BillingDetailsCalls } from "@openbot/ui/features/billing/BillingDetailsFields";
import { BuyLicenseDialog } from "@openbot/ui/features/billing/LicenseSection";
import { type LicenseUse, LicenseUseDialog } from "@openbot/ui/features/billing/LicenseUseDialog";
import { createLicenseStore } from "@openbot/ui/features/billing/license-store";
import { useText } from "@openbot/ui/text";
import { createEffect, createSignal, onSettled, Show, untrack } from "solid-js";
import { type DesktopAnalyticsProperties, desktopAnalytics } from "../../analytics";
import { trackLicenseEvent } from "./license-analytics";
import {
  claimLicenseReminder,
  licenseReminderDue,
  postponedLicenseReminderDue,
  postponeLicenseReminder,
  prepareLicenseReminder,
} from "./license-reminder";

interface LicenseActions {
  license: LicenseDesktopApi;
  billing: BillingDetailsCalls;
  onContactUs: () => void;
}

const OPEN_DELAY_MS = 4 * 60_000;
const QUIET_MS = 15_000;

interface ReminderProps extends LicenseActions {
  accountId: string;
  email: string;
  serverId: string;
  readHistory: (serverId: string) => Promise<SentMessageStats | null>;
}

export function LicenseReminder(props: ReminderProps) {
  const [offer, setOffer] = createSignal<{ state: LicenseState; again: boolean } | null>(null);
  createEffect(
    () => props.accountId,
    () => {
      setOffer(null);
    },
  );
  createEffect(
    () => ({
      id: props.accountId,
      email: props.email,
      license: props.license,
      serverId: props.serverId,
      readHistory: props.readHistory,
    }),
    ({ id, email, license, serverId, readHistory }) => {
      if (!id || !serverId) return;
      const controller = new AbortController();
      const { signal } = controller;
      let timer: number | undefined;
      let readyAt = Date.now() + OPEN_DELAY_MS;
      let claimed = false;
      let again = false;
      const stop = () => {
        controller.abort();
        window.clearTimeout(timer);
      };
      const activity = () => {
        readyAt = Math.max(readyAt, Date.now() + QUIET_MS);
      };
      function waitForPause() {
        if (signal.aborted) return true;
        if (!document.hasFocus() || document.hidden || dialogOpen()) activity();
        const delay = readyAt - Date.now();
        if (delay <= 0) return false;
        timer = window.setTimeout(check, delay);
        return true;
      }
      function check() {
        if (waitForPause()) return;
        if (!claimed && !licenseReminderDue(id, email)) return stop();
        void license
          .getState()
          .then(async (state) => {
            if (waitForPause()) return;
            if (
              !state.available ||
              state.coveredBy.length ||
              (state.license && isOpenBillingStatus(state.license.status))
            )
              return stop();
            if (!claimed) {
              again = postponedLicenseReminderDue(id);
              if (!licenseReminderDue(id, email) || !(await claimLicenseReminder(id, license))) return stop();
              claimed = true;
              if (waitForPause()) return;
            }
            stop();
            setOffer({ state, again });
          })
          .catch(stop);
      }
      void prepareLicenseReminder(id, serverId, readHistory, license).then(() => {
        if (signal.aborted || !licenseReminderDue(id, email)) return;
        for (const event of ["keydown", "input", "pointerdown", "wheel", "focus"]) {
          window.addEventListener(event, activity, { signal, capture: true, passive: true });
        }
        check();
      });
      return stop;
    },
  );
  return (
    <Show when={offer()} keyed>
      {(shown) => (
        <LicenseReminderFlow
          state={shown.state}
          again={shown.again}
          license={props.license}
          billing={props.billing}
          onContactUs={props.onContactUs}
          onRemindLater={() => postponeLicenseReminder(props.accountId)}
          onClose={() => setOffer(null)}
        />
      )}
    </Show>
  );
}

export function LicenseReminderFlow(
  props: LicenseActions & { state: LicenseState; again?: boolean; onRemindLater: () => void; onClose: () => void },
) {
  const { t } = useText();
  const again = untrack(() => props.again === true);
  const [buying, setBuying] = createSignal(again);
  const analytics = desktopAnalytics.scope();
  const track = (event: DesktopAnalyticsProperties<"license_action">) =>
    trackLicenseEvent({ ...event, entry_point: "reminder" }, analytics);
  onSettled(() => {
    track({ action: again ? "reminder_shown_again" : "reminder_shown" });
  });
  const store = createLicenseStore(
    () => props.license,
    () => false,
    track,
  );
  function answer(use: LicenseUse) {
    track({ action: "reminder_answered", license_use: use });
    if (use === "work") {
      store.track("buy_opened");
      setBuying(true);
      return;
    }
    toast.success(t("billing.license.reminder.thanks"));
    props.onClose();
  }
  function remindLater() {
    track({ action: "reminder_postponed" });
    props.onRemindLater();
    props.onClose();
  }
  return (
    <Show
      when={buying()}
      fallback={
        <LicenseUseDialog
          onAnswer={answer}
          onDismiss={(method) => {
            track({ action: "reminder_dismissed", dismiss_method: method });
            props.onClose();
          }}
        />
      }
    >
      <BuyLicenseDialog
        state={props.state}
        store={store}
        billingDetails={props.billing}
        declineLabel={t("billing.license.reminder.notNow")}
        onRemindLater={again ? undefined : remindLater}
        onContactUs={() => {
          analytics.track("sales_contact_clicked", { entry_point: "license_reminder" });
          props.onContactUs();
        }}
        onCheckoutClick={() => track({ action: "checkout_clicked" })}
        onClose={(reason) => {
          if (reason === "dismissed") track({ action: "buy_dismissed" });
          props.onClose();
        }}
      />
    </Show>
  );
}
