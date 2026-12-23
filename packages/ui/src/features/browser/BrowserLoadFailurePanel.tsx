import type { BrowserLoadFailure } from "@openbot/contracts/ipc";
import type { AppTranslate } from "@openbot/i18n";
import { Button } from "@openbot/ui";
import { useText } from "@openbot/ui/text";

function reasonText(t: AppTranslate, { host, reason }: BrowserLoadFailure): string {
  switch (reason) {
    case "refused":
      return t("browser.loadFailure.refused", { host });
    case "notFound":
      return t("browser.loadFailure.notFound", { host });
    case "offline":
      return t("browser.loadFailure.offline");
    case "timedOut":
      return t("browser.loadFailure.timedOut", { host });
    case "insecure":
      return t("error.backend.browserCertificateUntrusted");
    case "other":
      return t("browser.loadFailure.other", { host });
  }
}

export function BrowserLoadFailurePanel(props: {
  failure: BrowserLoadFailure;
  loading: boolean;
  onReload: () => void;
}) {
  const { t } = useText();
  return (
    <div class="browser-load-failure" role="alert">
      <strong>{t("browser.loadFailure.title")}</strong>
      <span>{reasonText(t, props.failure)}</span>
      <Button variant="secondary" size="sm" loading={props.loading} onClick={props.onReload}>
        {t("browser.reload")}
      </Button>
    </div>
  );
}
