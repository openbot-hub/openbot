import { useEffect, useRef } from "react";
import { Alert } from "react-native";
import { useBrowserPrintedPageState } from "@/features/workspace/components/use-live-workspace";
import { useText } from "@/shared/lib/text";

export function useBrowserPrintedPage(
  serverId: string,
  tabId: string | null,
  open: (path: string) => void,
  notify: (message: string) => void,
): void {
  const { t } = useText();
  const page = useBrowserPrintedPageState(serverId, tabId);
  const seen = useRef({ tabId, pageId: page?.id });

  useEffect(() => {
    const previous = seen.current;
    seen.current = { tabId, pageId: page?.id };
    if (!page || previous.tabId !== tabId || previous.pageId === page.id) return;
    const { path } = page;
    if (path === null) {
      notify(t("mobile.browser.printedPage.failed"));
      return;
    }
    Alert.alert(t("mobile.browser.printedPage.saved"), t("mobile.browser.printedPage.savedHint"), [
      { text: t("common.close"), style: "cancel" },
      { text: t("common.open"), onPress: () => open(path) },
    ]);
  }, [tabId, page, open, notify, t]);
}
