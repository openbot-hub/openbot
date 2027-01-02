import { browserPermissionSite } from "@openbot/contracts/team-protocol/browser-permissions-v1";
import { Alert, AlertActions, AlertContent, AlertDescription, AlertTitle, Button } from "@openbot/ui";
import { ignoreEarlyPointerAnswers } from "@openbot/ui/features/conversation/ui-blocks/ui-block-support";
import { useText } from "@openbot/ui/text";
import { onSettled } from "solid-js";
import type { BrowserLocationNoticeProps } from "./browser-full-view-types";

export function BrowserLocationNotice(props: BrowserLocationNoticeProps) {
  const { t } = useText();
  let notice: HTMLDivElement | undefined;
  onSettled(() => {
    const ignoreEarly = () => {
      if (notice) ignoreEarlyPointerAnswers(notice, () => true);
    };
    ignoreEarly();
    const firstFrame = requestAnimationFrame(ignoreEarly);
    return () => cancelAnimationFrame(firstFrame);
  });
  return (
    <Alert
      role="alert"
      class="browser-full-alert browser-location-notice"
      ref={(element: HTMLDivElement) => (notice = element)}
    >
      <AlertContent>
        <AlertTitle>{t("browser.location.title", { site: browserPermissionSite(props.request.origin) })}</AlertTitle>
        <AlertDescription>{props.error ?? t("browser.location.description")}</AlertDescription>
      </AlertContent>
      <AlertActions>
        <Button variant="ghost" size="sm" disabled={props.pending} onClick={() => props.onAnswer(false, false)}>
          {t("browser.location.block")}
        </Button>
        <Button variant="ghost" size="sm" disabled={props.pending} onClick={() => props.onAnswer(true, true)}>
          {t("browser.location.allowAlways")}
        </Button>
        <Button variant="default" size="sm" disabled={props.pending} onClick={() => props.onAnswer(true, false)}>
          {t("browser.location.allow")}
        </Button>
      </AlertActions>
    </Alert>
  );
}
