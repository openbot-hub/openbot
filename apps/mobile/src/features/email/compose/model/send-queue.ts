import type { EmailDraftRef, EmailSendInput, EmailSendResult } from "@openbot/contracts/ipc";
import type { useToast } from "heroui-native";
import { AppState } from "react-native";
import type { MobileEmailHost } from "@/features/email/api/email-host";
import { currentText } from "@/shared/lib/text";
import { COMPOSE_ERROR_KEYS } from "./compose-errors";
import { plainRef } from "./compose-reply";

export const UNDO_SEND_MS = 5_000;

type ToastManager = ReturnType<typeof useToast>["toast"];

export interface QueuedEmail {
  host: MobileEmailHost;
  input: EmailSendInput;
  draft: Promise<EmailDraftRef | null>;
  toast: ToastManager;
  onSent: () => void;
  restore: (draft: Promise<EmailDraftRef | null>) => void;
}

interface QueuedSend extends QueuedEmail {
  timer: ReturnType<typeof setTimeout> | undefined;
  toastId: string | undefined;
}

const queued = new Set<QueuedSend>();
let watchingApp = false;

function watchApp(): void {
  if (watchingApp) return;
  watchingApp = true;
  AppState.addEventListener("change", (state) => {
    if (state === "background") for (const entry of [...queued]) deliver(entry);
  });
}

async function sendWithDraft(entry: QueuedSend): Promise<EmailSendResult> {
  const draft = await entry.draft.catch(() => null);
  if (draft === null) return entry.host.send(entry.input);
  if (draft.accountId === entry.input.accountId) return entry.host.send({ ...entry.input, draft: plainRef(draft.ref) });
  void entry.host.deleteDraft({ accountId: draft.accountId, ref: plainRef(draft.ref) }).catch(() => undefined);
  return entry.host.send(entry.input);
}

function deliver(entry: QueuedSend): void {
  if (!queued.delete(entry)) return;
  clearTimeout(entry.timer);
  if (entry.toastId !== undefined) entry.toast.hide(entry.toastId);
  const undelivered = (description: string) => {
    const { t } = currentText();
    entry.toast.show({ variant: "danger", label: t("mobile.emailCompose.failed"), description });
    entry.restore(entry.draft.catch(() => null));
  };
  void sendWithDraft(entry)
    .then((result) => {
      const { t } = currentText();
      if (result.ok) entry.onSent();
      else undelivered(t(COMPOSE_ERROR_KEYS[result.error]));
    })
    .catch((error: unknown) => {
      const { t, errorMessage } = currentText();
      undelivered(errorMessage(error, t("mobile.emailCompose.failed")));
    });
}

export function queueEmailSend(email: QueuedEmail): void {
  watchApp();
  const { t } = currentText();
  const entry: QueuedSend = { ...email, timer: undefined, toastId: undefined };
  queued.add(entry);
  entry.toastId = entry.toast.show({
    variant: "default",
    label: t("mobile.emailCompose.sent"),
    actionLabel: t("mobile.emailCompose.undo"),
    duration: UNDO_SEND_MS,
    onActionPress: ({ hide }) => {
      hide();
      if (!queued.delete(entry)) return;
      clearTimeout(entry.timer);
      entry.restore(entry.draft);
    },
  });
  entry.timer = setTimeout(() => deliver(entry), UNDO_SEND_MS);
}
