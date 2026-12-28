import {
  AGENT_MEMORY_APP_NAMES,
  AGENT_MEMORY_CHOICES,
  AGENT_MEMORY_RECALL_BANK_LIMIT,
  type AgentMemoryApp,
  type AgentMemoryChoice,
  type AgentMemorySourceSettings,
  agentMemoryAppAccountId,
  agentMemoryAppSupportsSelfHosted,
  agentMemoryServerHostLabel,
  HINDSIGHT_LOCAL_DEFAULT_URL,
  hindsightSingleBankUrl,
  isAgentMemoryApp,
  isAgentMemoryBankId,
  isAgentMemoryRecallBankIds,
  isValidMemoryAppUrl,
  type UpdateAgentMemorySourceInput,
} from "@openbot/contracts/ipc";
import {
  BookMarked,
  Brain,
  Button,
  Checkbox,
  ConfirmDialog,
  Field,
  Input,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
  Server,
  SlidingTabs,
  Text,
  Textarea,
  UserRound,
} from "@openbot/ui";
import { SettingsLinkRow } from "@openbot/ui/components/SettingsPanel";
import { createEffect, createMemo, createSignal, createStore, createUniqueId, Show } from "solid-js";
import { useText } from "../../text";
import {
  McpSignInPageNote,
  McpSignInRelayControls,
  type McpSignInRelaySource,
  relayDescriptionKey,
} from "../settings/McpSignInPage";

export interface AgentMemorySourceRelay {
  page: McpSignInRelaySource;
  open(): void | Promise<void>;
  paste(address: string): Promise<void>;
  cancel(): void;
}

export interface SelfHostedMemorySourceConnection {
  url: string;
  apiKey?: string;
  keepApiKey?: boolean;
  isCancelled?: () => boolean;
}

export interface AgentMemorySourceApi {
  read(agentId: string): Promise<AgentMemorySourceSettings>;
  update(input: UpdateAgentMemorySourceInput): Promise<AgentMemorySourceSettings>;
  signIn(
    app: AgentMemoryApp,
    agentId: string,
    onRelay?: (relay: AgentMemorySourceRelay | null) => void,
  ): Promise<string>;
  connectSelfHosted?:
    | ((app: AgentMemoryApp, agentId: string, connection: SelfHostedMemorySourceConnection) => Promise<string>)
    | undefined;
  cancelSignIn?(app: AgentMemoryApp, agentId: string): void;
  subscribe?(agentId: string, listener: () => void): () => void;
}

type MemoryConnectionMode = "cloud" | "shared" | "local";

class SignInAbandoned extends Error {}

interface MemorySourceState {
  data: AgentMemorySourceSettings | null;
  busy: boolean;
  error: string | null;
  signingIn: AgentMemoryApp | null;
  mode: MemoryConnectionMode;
  serverUrl: string;
  apiKey: string;
  removeApiKey: boolean;
  bankId: string;
  sharedServerId: string | null;
  recallBanks: string | null;
}

export function AgentMemorySourceRows(props: {
  agentId: string;
  agentName: string;
  hostName?: string | undefined;
  api: AgentMemorySourceApi;
}) {
  const { t, errorMessage } = useText();
  const removeKeyId = createUniqueId();
  const [state, setState] = createStore<MemorySourceState>({
    data: null,
    busy: false,
    error: null,
    signingIn: null,
    mode: "cloud",
    serverUrl: HINDSIGHT_LOCAL_DEFAULT_URL,
    apiKey: "",
    removeApiKey: false,
    bankId: "",
    sharedServerId: null,
    recallBanks: null,
  });
  const [relay, setRelay] = createSignal<AgentMemorySourceRelay | null>(null);
  const [sharedFields, setSharedFields] = createSignal<HTMLDivElement>();
  let generation = 0;
  let request = 0;
  let signInAttempt = 0;
  let refresh = () => {};
  let waiting: AgentMemorySourceRelay | null = null;
  function showRelay(next: AgentMemorySourceRelay | null) {
    waiting = next;
    setRelay(next);
  }
  function stopRelay() {
    const current = waiting;
    if (!current) return;
    signInAttempt++;
    showRelay(null);
    current.cancel();
  }
  createEffect(
    () => [props.agentId, props.api] as const,
    ([agentId, api]) => {
      const current = ++generation;
      stopRelay();
      setState(() => ({
        data: null,
        busy: false,
        error: null,
        signingIn: null,
        mode: "cloud",
        serverUrl: HINDSIGHT_LOCAL_DEFAULT_URL,
        apiKey: "",
        removeApiKey: false,
        bankId: "",
        sharedServerId: null,
        recallBanks: null,
      }));
      const read = async () => {
        const latest = ++request;
        try {
          const data = await api.read(agentId);
          if (generation === current && request === latest)
            setState((s) => {
              if (s.data?.account?.mcpServerId !== data.account?.mcpServerId) s.recallBanks = null;
              s.data = data;
              s.error = null;
            });
        } catch (error) {
          if (generation === current && request === latest)
            setState((s) => {
              s.error = errorMessage(error, t("agentSettings.memorySource.readFailed"));
            });
        }
      };
      refresh = () => void read();
      refresh();
      const stop = api.subscribe?.(agentId, () => void read());
      return () => {
        generation++;
        stopRelay();
        stop?.();
      };
    },
  );
  const choiceName = (choice: AgentMemoryChoice) =>
    isAgentMemoryApp(choice)
      ? AGENT_MEMORY_APP_NAMES[choice]
      : choice === "off"
        ? t("agentSettings.memorySource.off")
        : t("agentSettings.memorySource.openbot");
  const supportsLocal = (target: AgentMemoryApp | null) =>
    target !== null && agentMemoryAppSupportsSelfHosted(target) && props.api.connectSelfHosted !== undefined;
  const supportsShared = (target: AgentMemoryApp | null) =>
    target === "hindsight" && state.data?.sharedServers !== undefined;
  const sharedServers = () => state.data?.sharedServers ?? [];
  const sharedServer = () => sharedServers().find((server) => server.mcpServerId === state.sharedServerId);
  function openConnectDialog(target: AgentMemoryApp) {
    const current = state.data?.memory === target ? state.data.account : null;
    const local = supportsLocal(target) && current?.selfHosted === true;
    const shared = supportsShared(target) && (current ? current.shared === true : sharedServers().length > 0);
    refresh();
    setState((s) => {
      s.signingIn = target;
      s.mode = shared ? "shared" : local ? "local" : "cloud";
      s.sharedServerId = current?.shared ? current.mcpServerId : (sharedServers()[0]?.mcpServerId ?? null);
      s.serverUrl = local && current?.url ? current.url : HINDSIGHT_LOCAL_DEFAULT_URL;
      s.apiKey = "";
      s.removeApiKey = false;
      s.bankId = local || shared ? (current?.bankId ?? "") : "";
      s.error = null;
    });
  }
  async function save(
    run: (api: AgentMemorySourceApi, agentId: string) => Promise<AgentMemorySourceSettings>,
    abandoned?: () => boolean,
  ): Promise<boolean> {
    const current = generation;
    const latest = ++request;
    setState((s) => {
      s.busy = true;
      s.error = null;
    });
    try {
      const data = await run(props.api, props.agentId);
      if (generation === current && request === latest)
        setState((s) => {
          s.data = data;
        });
      return true;
    } catch (error) {
      if (generation === current && !abandoned?.())
        setState((s) => {
          s.error = errorMessage(error, t("agentSettings.saveFailed"));
        });
      return false;
    } finally {
      if (generation === current)
        setState((s) => {
          s.busy = false;
        });
    }
  }
  function choose(next: AgentMemoryChoice) {
    if (state.busy || next === state.data?.memory) return;
    if (isAgentMemoryApp(next)) {
      openConnectDialog(next);
      return;
    }
    void save((api, agentId) => api.update({ agentId, memory: next }));
  }
  function enteredBank(url: string | undefined): string | null {
    const bankId = url && hindsightSingleBankUrl(url) ? "" : state.bankId.trim();
    if (!bankId || isAgentMemoryBankId(bankId)) return bankId;
    setState((s) => {
      s.error = t("agentSettings.memorySource.bankInvalid");
    });
    return null;
  }
  async function confirmShared(app: AgentMemoryApp) {
    const server = sharedServer();
    if (!server) {
      setState((s) => {
        s.error = sharedServers().length > 0 ? t("settings.transfer.copy.chooseServer") : signInDescription();
      });
      return;
    }
    const bankId = enteredBank(server.url);
    if (bankId === null) return;
    const attempt = ++signInAttempt;
    const current = () => attempt === signInAttempt;
    const saved = await save(
      (api, agentId) =>
        api.update({ agentId, memory: app, mcpServerId: server.mcpServerId, ...(bankId ? { bankId } : {}) }),
      () => !current(),
    );
    if (saved && current())
      setState((s) => {
        s.signingIn = null;
      });
  }
  function openRecallBanks() {
    setState((s) => {
      s.recallBanks = (account()?.recallBankIds ?? []).join("\n");
      s.error = null;
    });
  }
  function closeRecallBanks() {
    signInAttempt++;
    setState((s) => {
      s.recallBanks = null;
      s.error = null;
    });
  }
  async function saveRecallBanks() {
    const source = account();
    if (!source || state.recallBanks === null) return;
    const recallBankIds = state.recallBanks
      .split("\n")
      .map((bank) => bank.trim())
      .filter(Boolean);
    if (!isAgentMemoryRecallBankIds(recallBankIds, source.bankId ?? agentMemoryAppAccountId(props.agentId))) {
      setState((s) => {
        s.error = t("agentSettings.memorySource.moreBanksInvalid", { limit: AGENT_MEMORY_RECALL_BANK_LIMIT });
      });
      return;
    }
    const { mcpServerId, bankId } = source;
    const attempt = ++signInAttempt;
    const current = () => attempt === signInAttempt;
    const saved = await save(
      (api, agentId) =>
        api.update({ agentId, memory: "hindsight", mcpServerId, ...(bankId ? { bankId } : {}), recallBankIds }),
      () => !current(),
    );
    if (saved && current()) closeRecallBanks();
  }
  async function confirmLocal(app: AgentMemoryApp) {
    const connect = props.api.connectSelfHosted;
    if (!connect) return;
    const url = state.serverUrl.trim();
    if (!isValidMemoryAppUrl(url)) {
      setState((s) => {
        s.error = t("agentSettings.memorySource.urlInvalid");
      });
      return;
    }
    const bankId = enteredBank(url);
    if (bankId === null) return;
    const apiKey = state.apiKey.trim();
    const existing = state.data?.memory === app ? state.data.account : null;
    const keepApiKey = Boolean(
      existing?.selfHosted && existing.signedIn && existing.url === url && !apiKey && !state.removeApiKey,
    );
    const attempt = ++signInAttempt;
    const current = () => attempt === signInAttempt;
    const saved = await save(
      async (api, agentId) => {
        const mcpServerId = await connect(app, agentId, {
          url,
          ...(apiKey ? { apiKey } : {}),
          ...(keepApiKey ? { keepApiKey: true } : {}),
          isCancelled: () => !current(),
        });
        if (!current()) throw new SignInAbandoned();
        return api.update({
          agentId,
          memory: app,
          mcpServerId,
          ...(bankId ? { bankId } : {}),
        });
      },
      () => !current(),
    );
    if (saved && current())
      setState((s) => {
        s.signingIn = null;
      });
  }
  async function signIn() {
    const app = state.signingIn;
    if (!app) return;
    if (sharedMode()) {
      await confirmShared(app);
      return;
    }
    if (state.mode === "local" && supportsLocal(app)) {
      await confirmLocal(app);
      return;
    }
    const attempt = ++signInAttempt;
    const current = () => attempt === signInAttempt;
    const onRelay = (next: AgentMemorySourceRelay | null) => {
      if (current()) showRelay(next);
    };
    const saved = await save(
      async (api, agentId) => {
        const mcpServerId = await api.signIn(app, agentId, onRelay);
        if (!current()) throw new SignInAbandoned();
        return api.update({ agentId, memory: app, mcpServerId });
      },
      () => !current(),
    );
    if (saved && current())
      setState((s) => {
        s.signingIn = null;
      });
  }
  function cancelSignIn() {
    const app = state.signingIn;
    const relayed = waiting !== null;
    stopRelay();
    signInAttempt++;
    if (app && state.mode === "cloud" && state.busy && !relayed) props.api.cancelSignIn?.(app, props.agentId);
    setState((s) => {
      s.signingIn = null;
      s.error = null;
    });
  }
  const signInName = () => AGENT_MEMORY_APP_NAMES[state.signingIn ?? "hindsight"];
  const localMode = () => state.mode === "local" && supportsLocal(state.signingIn);
  const sharedMode = () => state.mode === "shared" && supportsShared(state.signingIn);
  const serverMode = () => localMode() || sharedMode();
  const signInTitle = () =>
    t(serverMode() ? "agentSettings.memorySource.localTitle" : "agentSettings.memorySource.signInTitle", {
      name: signInName(),
      agent: props.agentName,
    });
  const signInDescription = () => {
    if (sharedMode())
      return t(
        sharedServers().length > 0
          ? "agentSettings.memorySource.sharedDescription"
          : "agentSettings.memorySource.sharedEmpty",
        { name: signInName(), agent: props.agentName },
      );
    if (localMode())
      return t("agentSettings.memorySource.localDescription", { name: signInName(), agent: props.agentName });
    const waitingPage = relay()?.page;
    return waitingPage
      ? t(relayDescriptionKey(waitingPage), { page: waitingPage.authorizeHost, host: props.hostName ?? "" })
      : t("agentSettings.memorySource.signInDescription", { name: signInName(), agent: props.agentName });
  };
  const account = () => state.data?.account ?? null;
  const app = () => {
    const memory = state.data?.memory;
    return memory && isAgentMemoryApp(memory) ? memory : null;
  };
  const savedKeyMatchesUrl = () => {
    const current = state.data?.memory === state.signingIn ? state.data?.account : null;
    return Boolean(
      current?.selfHosted && current.signedIn && current.hasApiKey && current.url === state.serverUrl.trim(),
    );
  };
  const secondRowValue = () => {
    const current = account();
    if (current?.selfHosted || current?.shared) {
      if (!current.signedIn) return t("agentSettings.memorySource.connect");
      return agentMemoryServerHostLabel(current.url) ?? t("agentSettings.memorySource.connected");
    }
    return current?.signedIn ? t("agentSettings.memorySource.signedIn") : t("agentSettings.memorySource.signIn");
  };
  const onServer = () => account()?.selfHosted === true || account()?.shared === true;
  const recallBanksEditable = () => {
    const current = account();
    return (
      state.data?.sharedServers !== undefined &&
      app() === "hindsight" &&
      current?.signedIn === true &&
      !(current.url && hindsightSingleBankUrl(current.url))
    );
  };
  const recallBanksValue = () => (account()?.recallBankIds ?? []).join(", ");
  const bankAddress = () => (sharedMode() ? (sharedServer()?.url ?? "") : state.serverUrl);
  const sharedServerIds = createMemo(() => sharedServers().map((server) => server.mcpServerId));
  const sharedServerName = (id: string) => {
    const server = sharedServers().find((candidate) => candidate.mcpServerId === id);
    const host = agentMemoryServerHostLabel(server?.url);
    return server ? (host ? `${server.name} (${host})` : server.name) : "";
  };
  const secondRowIcon = () => (onServer() ? <Server aria-hidden="true" /> : <UserRound aria-hidden="true" />);
  const secondRowLabel = (current: AgentMemoryApp) =>
    t(onServer() ? "agentSettings.memorySource.server" : "agentSettings.memorySource.account", {
      name: AGENT_MEMORY_APP_NAMES[current],
    });
  const confirmLabel = () =>
    t(serverMode() ? "agentSettings.memorySource.connect" : "agentSettings.memorySource.signIn");
  const pendingLabel = () =>
    t(serverMode() ? "agentSettings.memorySource.connecting" : "agentSettings.memorySource.signingIn");
  const initialFocus = () => (localMode() ? ("field" as const) : ("confirm" as const));
  const signInError = () => (state.signingIn !== null ? (state.error ?? undefined) : undefined);
  const recallBanksError = () => (state.recallBanks !== null ? (state.error ?? undefined) : undefined);
  const apiKeyPlaceholder = () =>
    t(
      savedKeyMatchesUrl() && !state.removeApiKey
        ? "agentSettings.memorySource.apiKeySavedPlaceholder"
        : "agentSettings.memorySource.apiKeyPlaceholder",
    );
  const bankField = () => (
    <Show when={!hindsightSingleBankUrl(bankAddress())}>
      <Field label={t("agentSettings.memorySource.bank")}>
        <Input
          value={state.bankId}
          placeholder={t("agentSettings.memorySource.bankPlaceholder")}
          autocomplete="off"
          spellcheck={false}
          disabled={state.busy}
          onValueChange={(value) =>
            setState((s) => {
              s.bankId = value;
              s.error = null;
            })
          }
        />
      </Field>
    </Show>
  );
  return (
    <>
      <Select<AgentMemoryChoice>
        options={[...AGENT_MEMORY_CHOICES]}
        value={state.data?.memory ?? null}
        disabled={state.busy || !state.data}
        onChange={(next) => {
          if (next !== null) choose(next);
        }}
        itemComponent={(item) => <SelectItem item={item.item}>{choiceName(item.item.rawValue)}</SelectItem>}
      >
        <SelectTrigger class="agent-settings-runtime-row" aria-label={t("agentSettings.memorySource.title")}>
          <span class="settings-link-icon">
            <Brain aria-hidden="true" />
          </span>
          <span class="agent-settings-runtime-label">{t("agentSettings.memorySource.title")}</span>
          <SelectValue<AgentMemoryChoice>>
            {(select) => {
              const value = select.selectedOption() ?? state.data?.memory;
              return value ? choiceName(value) : "";
            }}
          </SelectValue>
        </SelectTrigger>
        <SelectContent />
      </Select>
      <Show when={app()}>
        {(current) => (
          <SettingsLinkRow
            icon={secondRowIcon()}
            label={secondRowLabel(current())}
            value={secondRowValue()}
            onClick={() => openConnectDialog(current())}
          />
        )}
      </Show>
      <Show when={recallBanksEditable()}>
        <SettingsLinkRow
          icon={<BookMarked aria-hidden="true" />}
          label={t("agentSettings.memorySource.moreBanks")}
          value={recallBanksValue()}
          onClick={openRecallBanks}
        />
      </Show>
      <Show when={state.signingIn === null && state.recallBanks === null && state.error}>
        {(message) => (
          <div class="agent-session-setting-notes">
            <Text role="alert">{message()}</Text>
            <Show when={!state.data}>
              <Button
                variant="outline"
                size="sm"
                onClick={() => {
                  const agentId = props.agentId;
                  void save((api) => api.read(agentId));
                }}
              >
                {t("common.retry")}
              </Button>
            </Show>
          </div>
        )}
      </Show>
      <ConfirmDialog
        open={state.signingIn !== null}
        tone="default"
        title={signInTitle()}
        description={signInDescription()}
        confirmLabel={confirmLabel()}
        pendingLabel={pendingLabel()}
        initialFocus={initialFocus()}
        dismissWhilePending
        error={signInError()}
        onCancel={cancelSignIn}
        onConfirm={signIn}
      >
        <Show when={(supportsLocal(state.signingIn) || supportsShared(state.signingIn)) && relay() === null}>
          <SlidingTabs.Root
            value={state.mode}
            onChange={(next) => {
              if (state.busy || (next !== "cloud" && next !== "shared" && next !== "local")) return;
              setState((s) => {
                s.mode = next;
                s.error = null;
              });
            }}
          >
            <SlidingTabs.List class="agent-memory-source-mode-tabs">
              <SlidingTabs.Trigger value="cloud" class="agent-memory-source-mode-tab" disabled={state.busy}>
                {t("agentSettings.memorySource.cloud")}
              </SlidingTabs.Trigger>
              <Show when={supportsShared(state.signingIn)}>
                <SlidingTabs.Trigger value="shared" class="agent-memory-source-mode-tab" disabled={state.busy}>
                  {t("marketplace.title")}
                </SlidingTabs.Trigger>
              </Show>
              <Show when={supportsLocal(state.signingIn)}>
                <SlidingTabs.Trigger value="local" class="agent-memory-source-mode-tab" disabled={state.busy}>
                  {t("agentSettings.memorySource.localServer")}
                </SlidingTabs.Trigger>
              </Show>
            </SlidingTabs.List>
          </SlidingTabs.Root>
        </Show>
        <Show when={sharedMode() && sharedServers().length > 0}>
          <div ref={setSharedFields} class="agent-memory-source-dialog-fields">
            <Select<string>
              options={sharedServerIds()}
              value={sharedServer()?.mcpServerId ?? null}
              placeholder={t("settings.transfer.copy.chooseServer")}
              disabled={state.busy}
              onChange={(next) => {
                if (next === null || next === state.sharedServerId) return;
                setState((s) => {
                  s.sharedServerId = next;
                  s.error = null;
                });
              }}
              itemComponent={(item) => <SelectItem item={item.item}>{sharedServerName(item.item.rawValue)}</SelectItem>}
            >
              <SelectTrigger aria-label={t("agentSettings.memorySource.server", { name: signInName() })}>
                <SelectValue<string>>{(select) => sharedServerName(select.selectedOption() ?? "")}</SelectValue>
              </SelectTrigger>
              <SelectContent mount={sharedFields()} />
            </Select>
            <Show when={sharedServer()}>{bankField()}</Show>
          </div>
        </Show>
        <Show when={localMode()}>
          <div class="agent-memory-source-dialog-fields">
            <Field label={t("agentSettings.memorySource.serverAddress")} required>
              <Input
                type="url"
                value={state.serverUrl}
                placeholder={HINDSIGHT_LOCAL_DEFAULT_URL}
                autocomplete="off"
                spellcheck={false}
                disabled={state.busy}
                onValueChange={(value) =>
                  setState((s) => {
                    s.serverUrl = value;
                    s.removeApiKey = false;
                    s.error = null;
                  })
                }
              />
            </Field>
            <Field label={t("agentSettings.memorySource.apiKey")}>
              <Input
                type="password"
                value={state.apiKey}
                placeholder={apiKeyPlaceholder()}
                autocomplete="off"
                spellcheck={false}
                disabled={state.busy}
                onValueChange={(value) =>
                  setState((s) => {
                    s.apiKey = value;
                    if (value.trim()) s.removeApiKey = false;
                    s.error = null;
                  })
                }
              />
            </Field>
            <Show when={savedKeyMatchesUrl() && !state.apiKey.trim()}>
              <label for={removeKeyId} class="agent-memory-source-remove-key">
                <Checkbox
                  id={removeKeyId}
                  checked={state.removeApiKey}
                  disabled={state.busy}
                  onChange={(event) =>
                    setState((s) => {
                      s.removeApiKey = event.currentTarget.checked;
                    })
                  }
                />
                <span>{t("agentSettings.memorySource.removeApiKey")}</span>
              </label>
            </Show>
            {bankField()}
          </div>
        </Show>
        <Show when={!serverMode() && relay()} keyed>
          {(waitingRelay) => (
            <>
              <McpSignInRelayControls
                page={waitingRelay.page}
                onOpen={waitingRelay.open}
                onPaste={waitingRelay.paste}
              />
              <Show when={props.hostName}>{(hostName) => <McpSignInPageNote hostName={hostName()} />}</Show>
            </>
          )}
        </Show>
      </ConfirmDialog>
      <ConfirmDialog
        open={state.recallBanks !== null}
        tone="default"
        title={t("agentSettings.memorySource.moreBanks")}
        description={t("agentSettings.memorySource.moreBanksDescription", { agent: props.agentName })}
        confirmLabel={t("common.save")}
        initialFocus="field"
        error={recallBanksError()}
        onCancel={closeRecallBanks}
        onConfirm={saveRecallBanks}
      >
        <Field label={t("agentSettings.memorySource.moreBanksHint", { limit: AGENT_MEMORY_RECALL_BANK_LIMIT })}>
          <Textarea
            value={state.recallBanks ?? ""}
            rows={4}
            autocomplete="off"
            spellcheck={false}
            disabled={state.busy}
            onValueChange={(value) =>
              setState((s) => {
                s.recallBanks = value;
                s.error = null;
              })
            }
          />
        </Field>
      </ConfirmDialog>
    </>
  );
}
