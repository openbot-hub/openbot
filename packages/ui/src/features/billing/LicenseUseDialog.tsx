import { BriefcaseBusiness, Button, Dialog, UserRound } from "@openbot/ui";
import { createUniqueId } from "solid-js";
import { useText } from "../../text";
import "./license-use.css";

function LicenseHands() {
  const pixels = createUniqueId();
  return (
    <div class="license-use-art" aria-hidden="true">
      <div class="license-arm">
        <span class="license-hand" />
      </div>
      <div class="license-arm license-arm-right">
        <span class="license-hand" />
      </div>
      <svg aria-hidden="true" class="license-heart" viewBox="0 0 44 40">
        <defs>
          <pattern id={pixels} width="4" height="4" patternUnits="userSpaceOnUse">
            <rect width="3.4" height="3.4" x="0.3" y="0.3" rx="0.7" fill="currentColor" />
          </pattern>
        </defs>
        <path
          fill={`url(#${pixels})`}
          d="M4 0H16V4H20V8H24V4H28V0H40V4H44V20H40V24H36V28H32V32H28V36H24V40H20V36H16V32H12V28H8V24H4V20H0V4H4Z"
        />
      </svg>
      <span class="license-spark" />
      <span class="license-spark" />
      <span class="license-spark" />
    </div>
  );
}

export type LicenseUse = "personal" | "work";
type DismissMethod = "escape" | "outside" | "other";

export function LicenseUseDialog(props: {
  onAnswer: (use: LicenseUse) => void;
  onDismiss: (method: DismissMethod) => void;
}) {
  let dismissMethod: DismissMethod = "other";
  const { t } = useText();
  let dialog: HTMLElement | undefined;
  return (
    <Dialog.Root open onOpenChange={(open) => !open && props.onDismiss(dismissMethod)}>
      <Dialog.Portal>
        <Dialog.Overlay class="license-use-overlay">
          <Dialog.Content
            as="section"
            class="license-use"
            ref={(element) => (dialog = element)}
            onEscapeKeyDown={() => {
              dismissMethod = "escape";
            }}
            onPointerDownOutside={() => {
              dismissMethod = "outside";
            }}
            onOpenAutoFocus={(event) => {
              event.preventDefault();
              dialog?.focus({ preventScroll: true });
            }}
          >
            <LicenseHands />
            <Dialog.Title as="h2">{t("billing.license.reminder.question")}</Dialog.Title>
            <Dialog.Description as="p">{t("billing.license.reminder.questionDetail")}</Dialog.Description>
            <div class="license-use-choices">
              <Button variant="outline" class="license-use-choice" onClick={() => props.onAnswer("personal")}>
                <UserRound aria-hidden="true" />
                <span>
                  <strong>{t("billing.license.reminder.personal")}</strong>
                  {t("billing.license.reminder.personalDetail")}
                </span>
              </Button>
              <Button
                variant="outline"
                class="license-use-choice"
                aria-haspopup="dialog"
                onClick={() => props.onAnswer("work")}
              >
                <BriefcaseBusiness aria-hidden="true" />
                <span>
                  <strong>{t("billing.license.reminder.work")}</strong>
                  {t("billing.license.reminder.workDetail")}
                </span>
              </Button>
            </div>
          </Dialog.Content>
        </Dialog.Overlay>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
