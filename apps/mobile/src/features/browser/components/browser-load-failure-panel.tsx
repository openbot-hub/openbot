import type { BrowserLoadFailure } from "@openbot/contracts/ipc";
import type { MobileTranslate } from "@openbot/i18n/mobile";
import { Button, Typography } from "heroui-native";
import { View } from "react-native";
import { useText } from "@/shared/lib/text";

function reasonText(t: MobileTranslate, { host, reason }: BrowserLoadFailure): string {
  switch (reason) {
    case "refused":
      return t("mobile.browser.loadFailure.refused", { host });
    case "notFound":
      return t("mobile.browser.loadFailure.notFound", { host });
    case "offline":
      return t("mobile.browser.loadFailure.offline");
    case "timedOut":
      return t("mobile.browser.loadFailure.timedOut", { host });
    case "insecure":
      return t("error.backend.browserCertificateUntrusted");
    case "other":
      return t("mobile.browser.loadFailure.other", { host });
  }
}

export function BrowserLoadFailurePanel({
  failure,
  onReload,
  insets,
}: {
  failure: BrowserLoadFailure;
  onReload: () => void;
  insets: { left: number; right: number };
}) {
  const { t } = useText();
  return (
    <View
      accessibilityLiveRegion="polite"
      className="absolute inset-0 items-center justify-center gap-4 bg-background"
      style={{ paddingLeft: insets.left, paddingRight: insets.right }}
    >
      <Typography.Paragraph align="center" weight="semibold">
        {t("mobile.browser.loadFailure.title")}
      </Typography.Paragraph>
      <Typography.Paragraph align="center" className="text-muted">
        {reasonText(t, failure)}
      </Typography.Paragraph>
      <Button variant="secondary" onPress={onReload}>
        <Button.Label>{t("mobile.browser.reload")}</Button.Label>
      </Button>
    </View>
  );
}
