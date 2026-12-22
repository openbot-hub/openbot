import { INPUT_LIMITS } from "@openbot/contracts/input-limits";
import { isBrowserUserAgent } from "@openbot/contracts/ipc";
import { ConfirmDialog, Field, Input, MonitorSmartphone, NativeSelect } from "@openbot/ui";
import { useText } from "@openbot/ui/text";
import { createSignal, For, Show, untrack } from "solid-js";
import { useBrowserPageCover } from "./browser-page-cover";
import {
  BROWSER_USER_AGENT_CHOICES,
  BROWSER_USER_AGENT_LABELS,
  BROWSER_USER_AGENT_PRESETS,
  type BrowserUserAgentChoice,
  browserUserAgentChoice,
  browserUserAgentChoiceOf,
} from "./browser-user-agents";

export interface BrowserUserAgentDialogProps {
  userAgent: string | null;
  onCancel: () => void;
  onSave: (userAgent: string | null) => Promise<void>;
}

export function BrowserUserAgentDialog(props: BrowserUserAgentDialogProps) {
  const { t, errorMessage } = useText();
  useBrowserPageCover(() => true);
  const initial = untrack(() => props.userAgent);
  const [choice, setChoice] = createSignal<BrowserUserAgentChoice>(browserUserAgentChoice(initial));
  const [custom, setCustom] = createSignal(initial ?? "");
  const [error, setError] = createSignal<string>();
  const customValue = () => custom().trim();
  const customError = () =>
    customValue().length > 0 && !isBrowserUserAgent(customValue()) ? t("browser.userAgent.invalid") : undefined;
  const chosenUserAgent = (): string | null | undefined => {
    const current = choice();
    if (current === "default") return null;
    if (current !== "custom") return BROWSER_USER_AGENT_PRESETS[current];
    return isBrowserUserAgent(customValue()) ? customValue() : undefined;
  };

  async function save(): Promise<void> {
    const userAgent = chosenUserAgent();
    if (userAgent === undefined) return;
    setError(undefined);
    try {
      await props.onSave(userAgent);
    } catch (failure) {
      setError(errorMessage(failure, t("browser.error.userAgent")));
    }
  }

  return (
    <ConfirmDialog
      open
      tone="default"
      icon={<MonitorSmartphone />}
      title={t("browser.userAgent.title")}
      description={t("browser.userAgent.description")}
      confirmLabel={t("common.save")}
      error={error()}
      onCancel={props.onCancel}
      onConfirm={() => (chosenUserAgent() === undefined ? undefined : save())}
    >
      <Field label={t("browser.userAgent.identity")}>
        <NativeSelect
          value={choice()}
          onChange={(event) => {
            const next = browserUserAgentChoiceOf(event.currentTarget.value);
            if (next) setChoice(next);
          }}
        >
          <For each={BROWSER_USER_AGENT_CHOICES}>
            {(option) => <option value={option}>{t(BROWSER_USER_AGENT_LABELS[option])}</option>}
          </For>
        </NativeSelect>
      </Field>
      <Show when={choice() === "custom"}>
        <Field label={t("browser.userAgent.customLabel")} error={customError()}>
          <Input
            value={custom()}
            maxlength={INPUT_LIMITS.browserUserAgent}
            spellcheck={false}
            autocomplete="off"
            onValueChange={setCustom}
          />
        </Field>
      </Show>
    </ConfirmDialog>
  );
}
