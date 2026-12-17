import { EMAIL_LIMITS, type EmailSuggestedReply } from "@openbot/contracts/ipc";
import { router } from "expo-router";
import { Button, Spinner, Typography } from "heroui-native";
import { useThemeColor } from "heroui-native/hooks";
import { useEffect, useRef, useState } from "react";
import { View } from "react-native";
import { useCSSVariable } from "uniwind";
import { SettingsRow, SettingsSection } from "@/features/settings/components/settings-content";
import { SheetFormField } from "@/shared/components/sheet-form-field";
import { SheetScrollView } from "@/shared/components/sheet-scroll-view";
import { haptics } from "@/shared/lib/haptics";
import { useText } from "@/shared/lib/text";
import { ArrowUp } from "@/shared/ui/icons";
import { useComposeBridge } from "../components/compose-bridge";

type Writing = "choices" | "one" | null;

export function ComposeSuggestionsScreen() {
  const { t, errorMessage } = useText();
  const bridge = useComposeBridge();
  const accent = String(useCSSVariable("--openbot-accent"));
  const accentForeground = String(useThemeColor("accent-foreground"));
  const [choices, setChoices] = useState<readonly EmailSuggestedReply[]>([]);
  const [writing, setWriting] = useState<Writing>("choices");
  const [instruction, setInstruction] = useState("");
  const [error, setError] = useState<string | null>(null);
  const mounted = useRef(true);

  useEffect(() => {
    mounted.current = true;
    const current = bridge.current;
    if (!current) {
      router.back();
      return;
    }
    current
      .suggest({ instruction: "", fresh: false })
      .then((replies) => {
        if (mounted.current) setChoices(replies);
      })
      .catch((cause: unknown) => {
        if (mounted.current) setError(errorMessage(cause, t("mobile.emailCompose.suggestFailed")));
      })
      .finally(() => {
        if (mounted.current) setWriting(null);
      });
    return () => {
      mounted.current = false;
    };
  }, [bridge, errorMessage, t]);

  const pick = (text: string) => {
    void haptics.selection();
    bridge.current?.pickReply(text);
    router.back();
  };

  const writeOne = () => {
    const wish = instruction.trim();
    const current = bridge.current;
    if (wish.length === 0 || writing !== null || !current) return;
    setWriting("one");
    setError(null);
    current
      .suggest({ instruction: wish, fresh: true })
      .then((replies) => {
        const first = replies[0];
        if (!mounted.current) return;
        if (first) pick(first.text);
        else setError(t("error.email.noReply"));
      })
      .catch((cause: unknown) => {
        if (mounted.current) setError(errorMessage(cause, t("mobile.emailCompose.suggestFailed")));
      })
      .finally(() => {
        if (mounted.current) setWriting(null);
      });
  };

  return (
    <SheetScrollView
      contentContainerClassName="gap-5 px-4 pb-safe-offset-5 pt-5"
      keyboardDismissMode="interactive"
      keyboardShouldPersistTaps="handled"
    >
      {writing !== null ? (
        <View accessibilityLiveRegion="polite" className="flex-row items-center gap-3 px-1 py-2">
          <Spinner size="sm" />
          <Typography.Paragraph className="text-grouped-secondary">
            {writing === "one" ? t("mobile.emailCompose.writingOne") : t("mobile.emailCompose.writing")}
          </Typography.Paragraph>
        </View>
      ) : null}
      {writing !== "choices" && choices.length > 0 ? (
        <SettingsSection>
          {choices.map((reply, index) => (
            <SettingsRow
              key={reply.text}
              disclosure={false}
              disabled={writing !== null}
              onPress={() => pick(reply.text)}
            >
              <Typography type="body-xs" weight="semibold" style={{ color: accent }}>
                {reply.label.trim() || t("mobile.emailCompose.option", { number: index + 1 })}
              </Typography>
              <Typography.Paragraph>{reply.text}</Typography.Paragraph>
            </SettingsRow>
          ))}
        </SettingsSection>
      ) : null}
      {writing === null && choices.length === 0 && error === null ? (
        <Typography.Paragraph className="px-1 text-grouped-secondary">
          {t("mobile.emailCompose.noSuggestions")}
        </Typography.Paragraph>
      ) : null}
      <SheetFormField
        label={t("mobile.emailCompose.custom")}
        hideLabel
        placeholder={t("mobile.emailCompose.custom")}
        value={instruction}
        editable={writing === null}
        maxLength={EMAIL_LIMITS.instruction}
        returnKeyType="send"
        onChangeText={setInstruction}
        onSubmitEditing={writeOne}
        trailing={
          <Button
            isIconOnly
            size="sm"
            variant="primary"
            className="mr-2"
            isDisabled={instruction.trim().length === 0 || writing !== null}
            accessibilityLabel={t("mobile.emailCompose.writeReply")}
            onPress={writeOne}
          >
            <ArrowUp size={18} color={accentForeground} />
          </Button>
        }
      />
      {error ? (
        <Typography.Paragraph accessibilityRole="alert" className="px-1 text-danger-text">
          {error}
        </Typography.Paragraph>
      ) : null}
    </SheetScrollView>
  );
}
