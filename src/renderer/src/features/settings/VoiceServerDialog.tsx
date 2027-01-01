import {
  sameCustomProviderOrigin,
  VOICE_SERVER_LIMITS,
  type VoiceServerConnection,
  type VoiceServerInput,
  type VoiceServerModels,
  type VoiceServerProbe,
  type VoiceServerProbeField,
  type VoiceServerRoutes,
  type VoiceServerSettings,
} from "@openbot/contracts/ipc";
import {
  fitVoiceServerRoutes,
  shortVoiceServerModel,
  voiceServerModelChoices,
  voiceServerSpeechChoice,
  voiceServerTakesOtherVoice,
  voiceServerVoiceChoices,
} from "@openbot/contracts/voice-server";
import type { AppTextKey } from "@openbot/i18n";
import {
  Button,
  Dialog,
  Field,
  Heading,
  IconButton,
  Input,
  ItemGroup,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
  Server,
  Switch,
  Text,
  X,
} from "@openbot/ui";
import { useText } from "@openbot/ui/text";
import { createSignal, createStore, For, onSettled, Show, untrack } from "solid-js";

const NO_ROUTES: VoiceServerRoutes = {
  dictation: false,
  speech: false,
  transcriptionModel: null,
  speechModel: null,
  voice: null,
};

const OTHER_VOICE = " other";
const ADDRESS_EXAMPLE = "http://studio.local:8000/v1";

function keyProblem(apiKey: string): AppTextKey | undefined {
  if (apiKey.length > VOICE_SERVER_LIMITS.apiKey) return "error.provider.apiKeyTooLong";
  if (apiKey && !/^[\x21-\x7e]+$/u.test(apiKey)) return "error.provider.keyInvalidCharacters";
  return undefined;
}

type TestState =
  | { status: "idle" }
  | { status: "loading" }
  | { status: "found" }
  | { status: "failed"; field: VoiceServerProbeField; message: string };

function createServerForm(
  saved: VoiceServerSettings | null,
  probe: (connection: VoiceServerConnection) => Promise<VoiceServerProbe>,
) {
  const { t, errorMessage } = useText();
  const [form, setForm] = createStore<{
    address: string;
    apiKey: string;
    routes: VoiceServerRoutes;
    test: TestState;
    known: VoiceServerModels | null;
    saving: boolean;
  }>({
    address: saved?.address ?? "",
    apiKey: "",
    routes: { ...(saved?.routes ?? NO_ROUTES) },
    test: { status: "idle" },
    known: null,
    saving: false,
  });
  let run = 0;
  const fail = (field: VoiceServerProbeField, message: string) =>
    setForm((draft) => {
      draft.test = { status: "failed", field, message };
    });
  const connect = async () => {
    const current = ++run;
    const apiKey = form.apiKey.trim();
    const problem = keyProblem(apiKey);
    if (problem) return fail("apiKey", t(problem));
    setForm((draft) => {
      draft.test = { status: "loading" };
    });
    const { speechModel } = form.routes;
    const result = await probe({ address: form.address.trim(), apiKey: apiKey || null, speechModel }).catch(
      (error: unknown): VoiceServerProbe => ({
        ok: false,
        field: "address",
        message: errorMessage(error, t("settings.voice.server.probeFailed")),
      }),
    );
    if (current !== run) return;
    if (!result.ok) return fail(result.field, errorMessage(result.message, t("settings.voice.server.probeFailed")));
    setForm((draft) => {
      draft.test = { status: "found" };
      draft.known = {
        transcription: [...result.models.transcription],
        speech: [...result.models.speech],
        other: [...result.models.other],
        voices: [...result.models.voices],
      };
      draft.routes = fitVoiceServerRoutes(draft.routes, result.models);
    });
  };
  const chooseSpeechModel = async (speechModel: string) => {
    const current = ++run;
    const before = { ...(speechModel === saved?.routes.speechModel ? saved.routes : form.routes) };
    setForm((draft) => {
      Object.assign(draft.routes, { speechModel, voice: null });
    });
    const result = await probe({
      address: form.address.trim(),
      apiKey: form.apiKey.trim() || null,
      speechModel,
    }).catch(() => null);
    if (current !== run) return;
    setForm((draft) => {
      if (!draft.known) return;
      draft.known.voices = result?.ok ? [...result.models.voices] : [];
      Object.assign(draft.routes, voiceServerSpeechChoice(draft.known, speechModel, before));
    });
  };
  return {
    form,
    chooseSpeechModel: (model: string) => void chooseSpeechModel(model),
    loadingVoices: () => form.routes.speech && form.routes.voice === null,
    connected: () => form.test.status === "found",
    testing: () => form.test.status === "loading",
    error: (field: VoiceServerProbeField) =>
      form.test.status === "failed" && form.test.field === field ? form.test.message : undefined,
    edit: (patch: { address?: string; apiKey?: string }) => {
      run += 1;
      setForm((draft) => {
        Object.assign(draft, patch);
        draft.test = { status: "idle" };
      });
    },
    connect,
    setRoutes: (change: (routes: VoiceServerRoutes) => void) => setForm((draft) => change(draft.routes)),
    setSaving: (saving: boolean) =>
      setForm((draft) => {
        draft.saving = saving;
      }),
    input: (): VoiceServerInput => ({
      address: form.address.trim(),
      apiKey: form.apiKey.trim() || null,
      routes: { ...form.routes },
    }),
  };
}

function OptionSelect(props: {
  label: string;
  options: readonly string[];
  value: string | null;
  onChange: (value: string) => void;
  mount: HTMLElement | undefined;
  disabled: boolean;
  format: (value: string) => string;
}) {
  return (
    <Select<string>
      class="settings-modal-select"
      options={[...props.options]}
      value={props.value}
      onChange={(next) => next && props.onChange(next)}
      disabled={props.disabled}
      placement="bottom-start"
      itemComponent={(selectProps) => (
        <SelectItem item={selectProps.item}>{props.format(selectProps.item.rawValue)}</SelectItem>
      )}
    >
      <SelectTrigger size="sm" aria-label={props.label}>
        <SelectValue<string>>
          {(state) => {
            const selected = state.selectedOption();
            return selected && props.format(selected);
          }}
        </SelectValue>
      </SelectTrigger>
      <SelectContent mount={props.mount} />
    </Select>
  );
}

function VoiceSelect(props: {
  label: string;
  models: VoiceServerModels;
  routes: VoiceServerRoutes;
  onChange: (voice: string) => void;
  mount: HTMLElement | undefined;
  disabled: boolean;
}) {
  const { t } = useText();
  const [list, setList] = createStore({ open: false, typing: false });
  let keepOpen = false;
  let typed = "";
  let trigger: HTMLButtonElement | undefined;
  const options = () => {
    const { speechModel, voice } = props.routes;
    if (voice === null) return [];
    const voices = voiceServerVoiceChoices(props.models, speechModel, voice);
    return voiceServerTakesOtherVoice(props.models, speechModel) ? [...voices, OTHER_VOICE] : [...voices];
  };
  const close = () => {
    if (typed.trim()) props.onChange(typed.trim());
    typed = "";
    trigger?.focus();
    setList(() => ({ open: false, typing: false }));
  };
  return (
    <Select<string>
      class="settings-modal-select"
      open={list.open}
      onOpenChange={(open) => {
        if (open) return setList(() => ({ open, typing: false }));
        if (!keepOpen) return close();
        keepOpen = false;
      }}
      options={options()}
      value={props.routes.voice}
      onChange={(next) => {
        typed = next === OTHER_VOICE ? typed : "";
        if (next === null) return;
        if (next !== OTHER_VOICE) return props.onChange(next);
        keepOpen = true;
        setList((draft) => {
          draft.typing = true;
        });
      }}
      disabled={props.disabled || props.routes.voice === null}
      placement="bottom-start"
      itemComponent={(item) => (
        <SelectItem item={item.item}>
          {item.item.rawValue === OTHER_VOICE ? t("settings.voice.server.route.otherVoice") : item.item.rawValue}
        </SelectItem>
      )}
    >
      <SelectTrigger
        ref={(element: HTMLButtonElement) => {
          trigger = element;
        }}
        size="sm"
        aria-label={props.label}
      >
        <SelectValue<string>>{() => props.routes.voice}</SelectValue>
      </SelectTrigger>
      <SelectContent
        mount={props.mount}
        footer={
          <Show when={list.typing}>
            <div class="settings-modal-link-command">
              <Input
                ref={(element: HTMLInputElement) => requestAnimationFrame(() => element.focus())}
                size="sm"
                aria-label={props.label}
                maxlength={VOICE_SERVER_LIMITS.name}
                autocomplete="off"
                spellcheck={false}
                onValueChange={(voice) => {
                  typed = voice;
                }}
                onKeyDown={(event: KeyboardEvent) => {
                  if (event.isComposing || (event.key !== "Enter" && event.key !== "Escape")) return;
                  event.preventDefault();
                  event.stopPropagation();
                  if (event.key === "Escape") typed = "";
                  close();
                }}
              />
              <Button type="button" size="sm" onClick={close}>
                {t("common.done")}
              </Button>
            </div>
          </Show>
        }
      />
    </Select>
  );
}

const ROUTES = [
  {
    capability: "transcription",
    label: "settings.voice.server.route.dictation",
    modelLabel: "settings.voice.server.route.dictationModel",
  },
  {
    capability: "speech",
    label: "settings.voice.server.route.speech",
    modelLabel: "settings.voice.server.route.speechModel",
  },
] as const satisfies readonly { capability: "transcription" | "speech"; label: AppTextKey; modelLabel: AppTextKey }[];

interface RoutesProps {
  models: VoiceServerModels;
  routes: VoiceServerRoutes;
  disabled: boolean;
  mount: HTMLElement | undefined;
  setRoutes: (change: (routes: VoiceServerRoutes) => void) => void;
  chooseSpeechModel: (model: string) => void;
}

function RouteLines(props: RoutesProps) {
  const { t } = useText();
  return (
    <ItemGroup class="settings-modal-card">
      <For each={ROUTES}>
        {(entry) => {
          const speech = entry.capability === "speech";
          const choices = () => voiceServerModelChoices(props.models, entry.capability);
          const models = () => choices().options;
          const available = () => models().length > 0;
          const on = () => available() && (speech ? props.routes.speech : props.routes.dictation);
          const model = () => (speech ? props.routes.speechModel : props.routes.transcriptionModel);
          const modelClass = () => (speech ? "voice-server-model" : "voice-server-model voice-server-wide");
          const locked = () => props.disabled || !available();
          const setOn = (next: boolean) => {
            const [first] = models();
            const choose = speech && next && props.routes.speechModel === null;
            props.setRoutes((routes) => {
              if (speech) routes.speech = next;
              else {
                routes.dictation = next;
                routes.transcriptionModel ??= first ?? null;
              }
            });
            if (choose && first) props.chooseSpeechModel(first);
          };
          const setModel = (next: string) => {
            if (next === model()) return;
            if (speech) return props.chooseSpeechModel(next);
            props.setRoutes((routes) => {
              routes.transcriptionModel = next;
            });
          };
          return (
            <div class="voice-server-line">
              <div class="voice-server-name">
                <Text variant="label">{t(entry.label)}</Text>
                <Show when={!available() || choices().other}>
                  <Text variant="caption" tone="secondary">
                    {t(available() ? "settings.voice.server.route.other" : "settings.voice.server.route.missing")}
                  </Text>
                </Show>
              </div>
              <Show when={on()}>
                <div class={modelClass()}>
                  <OptionSelect
                    label={t(entry.modelLabel)}
                    options={models()}
                    value={model()}
                    disabled={props.disabled}
                    mount={props.mount}
                    format={shortVoiceServerModel}
                    onChange={setModel}
                  />
                </div>
                <Show when={speech}>
                  <div class="voice-server-voice">
                    <VoiceSelect
                      label={t("settings.voice.server.route.voice")}
                      models={props.models}
                      routes={props.routes}
                      disabled={props.disabled}
                      mount={props.mount}
                      onChange={(next) =>
                        props.setRoutes((routes) => {
                          routes.voice = next;
                        })
                      }
                    />
                  </div>
                </Show>
              </Show>
              <div class="voice-server-end">
                <Switch aria-label={t(entry.label)} checked={on()} disabled={locked()} onChange={setOn} />
              </div>
            </div>
          );
        }}
      </For>
    </ItemGroup>
  );
}

export interface VoiceServerDialogProps {
  saved: VoiceServerSettings | null;
  probe: (connection: VoiceServerConnection) => Promise<VoiceServerProbe>;
  onSave: (input: VoiceServerInput) => Promise<boolean>;
  onClose: () => void;
}

export function VoiceServerDialog(props: VoiceServerDialogProps) {
  const { t } = useText();
  const saved = untrack(() => props.saved);
  const server = createServerForm(saved, (connection) => props.probe(connection));
  const [mount, setMount] = createSignal<HTMLElement | undefined>(undefined);
  const title = t(saved ? "settings.voice.server.dialog.editTitle" : "settings.voice.server.dialog.setUpTitle");
  const action = () => t(server.connected() ? "common.save" : "settings.voice.server.connect");
  const keySaved = () => saved?.hasApiKey === true && sameCustomProviderOrigin(saved.address, server.form.address);
  const keyPlaceholder = () => (keySaved() ? t("settings.voice.server.apiKeySaved") : undefined);
  const busy = () => server.testing() || server.form.saving;
  const ariaBusy = () => (busy() ? "true" : undefined);
  const routesLocked = () => !server.connected() || server.form.saving;
  const submitDisabled = () =>
    !server.form.address.trim() || server.form.saving || (server.connected() && server.loadingVoices());
  const submit = async () => {
    if (busy()) return;
    if (!server.connected()) return void server.connect();
    if (server.loadingVoices()) return;
    server.setSaving(true);
    const done = await props.onSave(server.input());
    server.setSaving(false);
    if (done) props.onClose();
  };
  onSettled(() => {
    if (saved) void server.connect();
  });

  return (
    <Dialog.Root open onOpenChange={(next) => !next && props.onClose()}>
      <Dialog.Portal>
        <Dialog.Overlay class="custom-provider-backdrop">
          <Dialog.Content as="section" class="custom-provider-dialog voice-server-dialog" aria-busy={ariaBusy()}>
            <Dialog.Title class="sr-only">{title}</Dialog.Title>
            <header class="custom-provider-header">
              <span class="custom-provider-mark" aria-hidden="true">
                <Server />
              </span>
              <div class="custom-provider-title">
                <Heading as="h2" size="md">
                  {title}
                </Heading>
                <Text tone="secondary" variant="caption">
                  {t("settings.voice.server.dialog.subtitle")}
                </Text>
              </div>
              <IconButton
                class="custom-provider-close"
                label={t("common.close")}
                variant="ghost"
                onClick={props.onClose}
              >
                <X />
              </IconButton>
            </header>
            <form
              class="custom-provider-body"
              ref={setMount}
              onSubmit={(event) => {
                event.preventDefault();
                void submit();
              }}
            >
              <div class="custom-provider-form">
                <Field label={t("settings.voice.server.address")} error={server.error("address")}>
                  <Input
                    value={server.form.address}
                    onValueChange={(address) => server.edit({ address })}
                    placeholder={ADDRESS_EXAMPLE}
                    inputmode="url"
                    autocomplete="off"
                    spellcheck={false}
                  />
                </Field>
                <Field label={t("settings.voice.server.apiKey")} error={server.error("apiKey")}>
                  <Input
                    type="password"
                    value={server.form.apiKey}
                    onValueChange={(apiKey) => server.edit({ apiKey })}
                    placeholder={keyPlaceholder()}
                    autocomplete="off"
                    spellcheck={false}
                  />
                </Field>
                <Show when={server.form.known}>
                  {(models) => (
                    <section class="custom-provider-rows" aria-label={t("settings.voice.server.useFor")}>
                      <div class="custom-provider-rows-heading">
                        <Text variant="label-sm">{t("settings.voice.server.useFor")}</Text>
                      </div>
                      <RouteLines
                        models={models()}
                        routes={server.form.routes}
                        disabled={routesLocked()}
                        mount={mount()}
                        setRoutes={server.setRoutes}
                        chooseSpeechModel={server.chooseSpeechModel}
                      />
                    </section>
                  )}
                </Show>
              </div>
              <footer class="custom-provider-actions">
                <Button
                  type="submit"
                  variant="default"
                  disabled={submitDisabled()}
                  loading={server.testing()}
                  loadingLabel={t("settings.voice.server.connecting")}
                >
                  {action()}
                </Button>
              </footer>
            </form>
          </Dialog.Content>
        </Dialog.Overlay>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
