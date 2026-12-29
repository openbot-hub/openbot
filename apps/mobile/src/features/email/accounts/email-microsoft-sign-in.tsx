import { useQueryClient } from "@tanstack/react-query";
import { Button, Spinner } from "heroui-native";
import { useEffect, useState } from "react";
import { View } from "react-native";
import { useCSSVariable } from "uniwind";
import { useQueryScope } from "@/features/auth/context/mobile-session-context";
import { FormError, FormHint } from "@/features/email/accounts/email-accounts-parts";
import { useEmailToast } from "@/features/email/accounts/email-library";
import { refreshEmailOverview } from "@/features/email/hooks/use-email-overview";
import { RELAY_PASTE_PLACEHOLDER, useMcpSignInRelay } from "@/features/servers/model/use-mcp-sign-in-relay";
import { SheetFormField } from "@/shared/components/sheet-form-field";
import { haptics } from "@/shared/lib/haptics";
import { useText } from "@/shared/lib/text";

export function EmailMicrosoftSignIn({
  serverId,
  address,
  onActive,
  onDone,
}: {
  serverId: string;
  address: string;
  onActive?: (active: boolean) => void;
  onDone?: () => void;
}) {
  const { t, errorMessage } = useText();
  const actionForeground = String(useCSSVariable("--openbot-action-foreground"));
  const relay = useMcpSignInRelay(serverId);
  const queryClient = useQueryClient();
  const queryScope = useQueryScope();
  const toast = useEmailToast();
  const [callback, setCallback] = useState("");
  const [failure, setFailure] = useState<string | null>(null);
  const page = relay.state.phase === "signIn" ? relay.state : null;
  const waiting = relay.state.phase !== "idle";

  useEffect(() => () => onActive?.(false), [onActive]);

  async function signIn() {
    if (waiting) return;
    onActive?.(true);
    setFailure(null);
    setCallback("");
    try {
      await relay.signIn({ email: address });
    } catch (cause) {
      if (!relay.mounted.current) return;
      void haptics.notification("error");
      setFailure(errorMessage(cause, t("mobile.emailAccounts.signIn.failed")));
      onActive?.(false);
      return;
    }
    if (!relay.mounted.current) return;
    void haptics.notification("success");
    toast(t("mobile.emailAccounts.connect.connected", { address }));
    await refreshEmailOverview(queryClient, queryScope, serverId);
    onDone?.();
  }

  return (
    <View className="gap-3">
      {page ? (
        <>
          <FormHint
            text={t(
              page.returnsToApp ? "mobile.emailAccounts.signIn.waiting" : "mobile.emailAccounts.signIn.pasteRequired",
            )}
          />
          {page.paste ? (
            <SheetFormField
              label={t("mobile.marketplace.app.pasteLabel")}
              placeholder={RELAY_PASTE_PLACEHOLDER}
              value={callback}
              autoCapitalize="none"
              autoCorrect={false}
              inputMode="url"
              onChangeText={setCallback}
            />
          ) : null}
          {page.paste ? (
            <Button
              className="bg-action"
              feedbackVariant="scale"
              isDisabled={!callback.trim() || relay.pasting}
              onPress={() => void relay.paste(callback)}
            >
              {relay.pasting ? <Spinner size="sm" color={actionForeground} /> : null}
              <Button.Label className="text-action-foreground">{t("mobile.marketplace.app.finishSignIn")}</Button.Label>
            </Button>
          ) : null}
          <Button variant="secondary" feedbackVariant="scale" onPress={relay.reopen}>
            <Button.Label>{t("mobile.marketplace.app.openAgain")}</Button.Label>
          </Button>
        </>
      ) : (
        <Button
          className="bg-action"
          feedbackVariant="scale"
          isDisabled={waiting || address === ""}
          onPress={() => void signIn()}
        >
          {waiting ? <Spinner size="sm" color={actionForeground} /> : null}
          <Button.Label className="text-action-foreground">
            {waiting ? t("mobile.marketplace.app.waiting") : t("mobile.emailAccounts.signIn.microsoft")}
          </Button.Label>
        </Button>
      )}
      <FormError error={failure ?? relay.error} />
    </View>
  );
}
