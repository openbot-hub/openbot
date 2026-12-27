import {
  agentMemoryAppHasAuthHeader,
  agentMemoryServerHostLabel,
  HINDSIGHT_LOCAL_DEFAULT_URL,
  isMarketplaceHindsightSelfHosted,
  isValidMemoryAppUrl,
  marketplaceHindsightConfig,
} from "@openbot/contracts/ipc";
import { withoutMcpAccountFragment } from "@openbot/contracts/mcp-accounts";
import {
  Alert,
  AlertContent,
  AlertDescription,
  AlertIcon,
  Button,
  Checkbox,
  Field,
  Input,
  ShieldCheck,
  SlidingTabs,
  Text,
  TriangleAlert,
} from "@openbot/ui";
import { createStore, createUniqueId, Show, untrack } from "solid-js";
import { useText } from "../../text";
import { createConnectRun, type McpConnectBaseProps, McpConnectShell } from "./McpConnectShell";

export const HINDSIGHT_CLOUD_NAME = "Hindsight Cloud";

export interface McpHindsightServerDialogProps extends McpConnectBaseProps {
  onCloud: () => void;
  hostName?: string | undefined;
}

export function McpHindsightServerDialog(props: McpHindsightServerDialogProps) {
  const { t } = useText();
  const removeKeyId = createUniqueId();
  const { state, busy, forget, attempt } = createConnectRun(props);
  const saved = untrack(() => props.subject.config);
  const savedUrl = isMarketplaceHindsightSelfHosted(saved) ? withoutMcpAccountFragment(saved.url) : null;
  const [form, setForm] = createStore({
    selfHosted: savedUrl !== null,
    url: savedUrl ?? HINDSIGHT_LOCAL_DEFAULT_URL,
    apiKey: "",
    removeKey: false,
    touched: false,
  });
  const host = () => props.hostName ?? t("mcp.connect.thisComputer");
  const validUrl = () => isValidMemoryAppUrl(form.url);
  const urlError = () => (form.touched && !validUrl() ? t("agentSettings.memorySource.urlInvalid") : undefined);
  const keySaved = () => form.url.trim() === savedUrl && agentMemoryAppHasAuthHeader(saved);
  const keyPlaceholder = () =>
    t(
      keySaved() && !form.removeKey
        ? "agentSettings.memorySource.apiKeySavedPlaceholder"
        : "agentSettings.memorySource.apiKeyPlaceholder",
    );
  const description = () => {
    if (!form.selfHosted) return t("mcp.hindsight.cloudDescription", { host: host() });
    const address = validUrl() ? agentMemoryServerHostLabel(form.url) : null;
    return address
      ? t("mcp.hindsight.selfHostedDescription", { host: host(), address })
      : t("mcp.hindsight.selfHostedNoAddress");
  };
  const actionLabel = () => {
    if (!form.selfHosted) return t("common.continue");
    return state.phase === "failed" ? t("common.tryAgain") : t("mcp.connect.connect");
  };

  function submit() {
    if (!form.selfHosted) {
      props.onCloud();
      return;
    }
    setForm((current) => {
      current.touched = true;
    });
    if (!validUrl()) return;
    const keep = keySaved() && !form.removeKey && !form.apiKey.trim();
    void attempt(async () => (keep ? saved : marketplaceHindsightConfig(saved, form.url, form.apiKey)));
  }

  return (
    <McpConnectShell
      {...props}
      state={state}
      busy={busy}
      description={description()}
      onSubmit={submit}
      action={
        <Button type="submit" size="sm" loading={busy()} loadingLabel={t("common.connecting")}>
          {actionLabel()}
        </Button>
      }
    >
      <SlidingTabs.Root
        value={form.selfHosted ? "self-hosted" : "cloud"}
        onChange={(next) => {
          if (busy()) return;
          setForm((current) => {
            current.selfHosted = next === "self-hosted";
          });
          forget();
        }}
      >
        <SlidingTabs.List class="mcp-hindsight-tabs">
          <SlidingTabs.Trigger value="cloud" disabled={busy()}>
            {HINDSIGHT_CLOUD_NAME}
          </SlidingTabs.Trigger>
          <SlidingTabs.Trigger value="self-hosted" disabled={busy()}>
            {t("mcp.hindsight.selfHosted")}
          </SlidingTabs.Trigger>
        </SlidingTabs.List>
      </SlidingTabs.Root>
      <Show when={!form.selfHosted && savedUrl !== null}>
        <Alert tone="warning" role="status">
          <AlertIcon>
            <TriangleAlert />
          </AlertIcon>
          <AlertContent>
            <AlertDescription>{t("mcp.hindsight.cloudReplacesSelfHosted")}</AlertDescription>
          </AlertContent>
        </Alert>
      </Show>
      <Show when={form.selfHosted}>
        <div class="mcp-connect-card">
          <div class="mcp-connect-row">
            <Field label={t("agentSettings.memorySource.serverAddress")} required error={urlError()}>
              <Input
                type="url"
                autocomplete="off"
                spellcheck={false}
                placeholder={HINDSIGHT_LOCAL_DEFAULT_URL}
                value={form.url}
                disabled={busy()}
                onValueChange={(value) => {
                  setForm((current) => {
                    current.url = value;
                    current.removeKey = false;
                  });
                  forget();
                }}
              />
            </Field>
          </div>
          <div class="mcp-connect-row">
            <Field label={t("agentSettings.memorySource.apiKey")}>
              <Input
                type="password"
                autocomplete="off"
                spellcheck={false}
                placeholder={keyPlaceholder()}
                value={form.apiKey}
                disabled={busy()}
                onValueChange={(value) => {
                  setForm((current) => {
                    current.apiKey = value;
                  });
                  forget();
                }}
              />
            </Field>
            <Show when={keySaved() && !form.apiKey.trim()}>
              <label for={removeKeyId} class="agent-memory-source-remove-key">
                <Checkbox
                  id={removeKeyId}
                  checked={form.removeKey}
                  disabled={busy()}
                  onChange={(event) =>
                    setForm((current) => {
                      current.removeKey = event.currentTarget.checked;
                    })
                  }
                />
                <span>{t("agentSettings.memorySource.removeApiKey")}</span>
              </label>
            </Show>
          </div>
          <p class="mcp-connect-row mcp-connect-privacy">
            <ShieldCheck aria-hidden="true" />
            <Text as="span" tone="muted">
              {t("mcp.connect.keptOn", { host: host() })}
            </Text>
          </p>
        </div>
      </Show>
    </McpConnectShell>
  );
}
