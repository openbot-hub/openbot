import type {
  CustomProviderSummary,
  CustomProviderUsage,
  CustomProviderUsageAmount,
  CustomProviderUsageTest,
  SaveCustomProviderUsageInput,
} from "@openbot/contracts/ipc";
import { CUSTOM_PROVIDER_USAGE_AMOUNTS, CUSTOM_PROVIDER_USAGE_LIMITS } from "@openbot/contracts/ipc";
import type { AppTextKey } from "@openbot/i18n";
import {
  CUSTOM_PROVIDER_USAGE_AMOUNT_TEXT,
  type CustomProviderUsageDraft,
  customProviderUsageDraft,
  customProviderUsageErrors,
  customProviderUsageInput,
  customProviderUsagePreview,
  hasCustomProviderUsageError,
  savesCustomProviderSecret,
  type TestedCustomProviderUsage,
} from "@openbot/team-client/custom-provider-usage";
import {
  Button,
  ChevronsUpDown,
  Dialog,
  DropdownMenu,
  Field,
  Input,
  RefreshCw,
  SlidersHorizontal,
  Switch,
  Text,
  Trash2,
} from "@openbot/ui";
import {
  createEffect,
  createMemo,
  createSignal,
  createStore,
  createUniqueId,
  For,
  onSettled,
  Show,
  untrack,
} from "solid-js";
import { createScrollFades } from "../../components/createScrollFades";
import { useText } from "../../text";
import { CustomProviderHeader } from "./CustomProviderHeader";
import {
  type CustomHeaderDraft,
  customHeaderErrors,
  customHeaderInputs,
  savedHeaderDrafts,
} from "./custom-provider-form";
import { customProviderUsageText } from "./custom-provider-usage-text";
import { HeaderRows } from "./HeaderRows";

const URL_PLACEHOLDER = "https://api.example.com/v1/credits";
const PATH_PLACEHOLDER = {
  remaining: "data.balance",
  used: "data.total_usage",
  total: "data.total_credits",
} as const satisfies Record<CustomProviderUsageAmount, string>;
const DIVIDE_BY_PLACEHOLDER = "1";
const UNIT_PLACEHOLDER = "USD";

export interface CustomProviderUsageSettings {
  readings: readonly CustomProviderUsage[];
  onSave: (input: SaveCustomProviderUsageInput) => Promise<void>;
  onRemove: (id: string) => Promise<void>;
  onTest: (input: SaveCustomProviderUsageInput) => Promise<CustomProviderUsageTest>;
}

interface UsageFormDraft extends CustomProviderUsageDraft {
  headers: CustomHeaderDraft[];
}

type UsageAction = "test" | "save" | "remove";

const FAILED_TEXT = {
  test: "usageReadout.testFailed",
  save: "usageReadout.saveFailed",
  remove: "usageReadout.removeFailed",
} as const satisfies Record<UsageAction, AppTextKey>;

export function CustomProviderUsageDialog(props: {
  provider: CustomProviderSummary | null;
  usage: CustomProviderUsageSettings;
  onClose: () => void;
}) {
  const { t, format, errorMessage } = useText();
  const keyLabelId = createUniqueId();
  const keyHintId = createUniqueId();
  const savedDraft = (provider: CustomProviderSummary | null): UsageFormDraft => ({
    ...customProviderUsageDraft(provider ?? { hasApiKey: false }),
    headers: savedHeaderDrafts(provider?.usageReadout?.headerNames),
  });
  const [provider, setProvider] = createSignal<CustomProviderSummary | null>(untrack(() => props.provider));
  const [draft, setDraft] = createStore<UsageFormDraft>(untrack(() => savedDraft(props.provider)));
  const [checked, setChecked] = createSignal<"test" | "save" | null>(null);
  const [running, setRunning] = createSignal<UsageAction | null>(null);
  const [failure, setFailure] = createSignal<string | null>(null);
  const [tested, setTested] = createSignal<TestedCustomProviderUsage | null>(null);
  const [mount, setMount] = createSignal<HTMLElement | undefined>(undefined);
  let opened = 0;

  createEffect(
    () => props.provider,
    (next, previous) => {
      if (!next || next.id === previous?.id) return;
      opened += 1;
      setProvider(next);
      setDraft(() => untrack(() => savedDraft(next)));
      setChecked(null);
      setRunning(null);
      setFailure(null);
      setTested(null);
    },
  );

  const busy = () => running() !== null;
  const headerErrors = () => customHeaderErrors(draft.headers, CUSTOM_PROVIDER_USAGE_LIMITS.headers, t);
  const errorsFor = (purpose: "test" | "save") =>
    customProviderUsageErrors(draft, provider() ?? { baseUrl: "" }, purpose);
  const shown = () => {
    const purpose = checked();
    return purpose ? errorsFor(purpose) : null;
  };
  const errorText = (key: AppTextKey | undefined) => (key ? t(key) : undefined);
  const input = (): SaveCustomProviderUsageInput =>
    customProviderUsageInput(provider()?.id ?? "", draft, customHeaderInputs(draft.headers));
  const preview = createMemo(() => customProviderUsagePreview(input(), tested()));
  const previewText = () => {
    const amounts = preview()?.amounts;
    return amounts ? customProviderUsageText({ ...amounts, unit: input().unit }, { t, format }) : "";
  };
  const pathError = (amount: CustomProviderUsageAmount) =>
    errorText(shown()?.paths[amount]) ?? (preview()?.missing.includes(amount) ? t("usageReadout.missing") : undefined);
  const sendsSavedKey = () => {
    const target = provider();
    return draft.usesProviderKey || (target !== null && savesCustomProviderSecret(target));
  };

  const fades = createScrollFades();
  onSettled(() => fades.stop);
  createEffect(
    () => ({ headers: draft.headers.length, errors: shown(), fields: preview()?.fields.length }),
    () => fades.remeasure(),
  );

  function valid(purpose: "test" | "save"): boolean {
    setChecked(purpose);
    setFailure(null);
    return !busy() && !hasCustomProviderUsageError(errorsFor(purpose)) && !headerErrors().some(Boolean);
  }

  async function run<Result>(
    action: UsageAction,
    call: () => Promise<Result>,
    done: (result: Result) => void,
  ): Promise<void> {
    const request = opened;
    setRunning(action);
    setFailure(null);
    try {
      const result = await call();
      if (request === opened) done(result);
    } catch (error) {
      if (request === opened) setFailure(errorMessage(error, t(FAILED_TEXT[action])));
    } finally {
      if (request === opened) setRunning(null);
    }
  }

  function test(): void {
    if (!valid("test")) return;
    const asked = input();
    setTested(null);
    void run(
      "test",
      () => props.usage.onTest(asked),
      (answer) => setTested({ input: asked, answer }),
    );
  }

  function save(): void {
    if (!valid("save")) return;
    const next = input();
    void run("save", () => props.usage.onSave(next), props.onClose);
  }

  function remove(): void {
    const target = provider();
    if (busy() || !target) return;
    void run("remove", () => props.usage.onRemove(target.id), props.onClose);
  }

  function setPath(amount: CustomProviderUsageAmount, path: string): void {
    setDraft((state) => {
      state.paths[amount] = path;
    });
  }

  return (
    <Dialog.Root open={props.provider !== null} onOpenChange={(open) => !open && props.onClose()}>
      <Dialog.Portal>
        <Dialog.Overlay class="custom-provider-backdrop">
          <Dialog.Content
            as="section"
            class="custom-provider-dialog"
            aria-busy={busy() ? "true" : undefined}
            ref={setMount}
          >
            <Dialog.Title class="sr-only">{t("usageReadout.openLabel", { name: provider()?.name ?? "" })}</Dialog.Title>
            <Dialog.Description class="sr-only">
              {t("usageReadout.description", { name: provider()?.name ?? "" })}
            </Dialog.Description>
            <CustomProviderHeader
              icon={<SlidersHorizontal />}
              title={t("usageReadout.title")}
              subtitle={t("usageReadout.description", { name: provider()?.name ?? "" })}
              busy={busy()}
              onClose={props.onClose}
            />
            <form
              class="custom-provider-body"
              novalidate
              onSubmit={(event) => {
                event.preventDefault();
                save();
              }}
            >
              <div class={["custom-provider-form", fades.classes()]} ref={fades.bind} onScroll={fades.measure}>
                <Field
                  label={t("usageReadout.url")}
                  description={t("usageReadout.urlHint")}
                  error={errorText(shown()?.url)}
                  required
                >
                  <Input
                    value={draft.url}
                    onValueChange={(value) =>
                      setDraft((state) => {
                        state.url = value;
                      })
                    }
                    placeholder={URL_PLACEHOLDER}
                    inputmode="url"
                    autocomplete="off"
                    spellcheck={false}
                    maxlength={CUSTOM_PROVIDER_USAGE_LIMITS.url}
                    disabled={busy()}
                  />
                </Field>
                <Show when={sendsSavedKey()}>
                  <div class="custom-provider-usage-key">
                    <div class="custom-provider-usage-key-copy">
                      <Text variant="label-sm" id={keyLabelId}>
                        {t("usageReadout.key")}
                      </Text>
                      <Show
                        when={errorText(shown()?.usesProviderKey)}
                        fallback={
                          <Text tone="muted" variant="caption" id={keyHintId}>
                            {t("usageReadout.keyHint")}
                          </Text>
                        }
                      >
                        {(message) => (
                          <Text tone="danger" variant="caption" role="alert" id={keyHintId}>
                            {message()}
                          </Text>
                        )}
                      </Show>
                    </div>
                    <Switch
                      checked={draft.usesProviderKey}
                      disabled={busy()}
                      aria-labelledby={keyLabelId}
                      aria-describedby={keyHintId}
                      onChange={(on: boolean) =>
                        setDraft((state) => {
                          state.usesProviderKey = on;
                        })
                      }
                    />
                  </div>
                </Show>
                <HeaderRows
                  headers={draft.headers}
                  limit={CUSTOM_PROVIDER_USAGE_LIMITS.headers}
                  busy={busy()}
                  rowError={(index) => (checked() ? headerErrors()[index] : undefined)}
                  onChange={(change) =>
                    setDraft((state) => {
                      change(state.headers);
                    })
                  }
                />
                <section class="custom-provider-rows" aria-label={t("usageReadout.paths")}>
                  <div class="custom-provider-rows-heading">
                    <Text variant="label-sm">{t("usageReadout.paths")}</Text>
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      class="custom-provider-discover"
                      loading={running() === "test"}
                      disabled={busy()}
                      onClick={test}
                    >
                      <RefreshCw aria-hidden="true" />
                      {t("usageReadout.test")}
                    </Button>
                  </div>
                  <Text tone="muted" variant="caption">
                    {t("usageReadout.pathsHint")}
                  </Text>
                  <Show when={preview()}>
                    {(answer) => (
                      <div class="custom-provider-usage-answer" role="status">
                        <Show when={previewText()}>{(text) => <Text variant="label-sm">{text()}</Text>}</Show>
                        <Text tone="muted" variant="caption">
                          {answer().fields.length > 0 ? t("usageReadout.found") : t("usageReadout.foundNone")}
                        </Text>
                        <For each={answer().fields} keyed={(field) => field.path}>
                          {(field) => (
                            <DropdownMenu.Root placement="bottom-start" gutter={4}>
                              <DropdownMenu.Trigger
                                class="ui-select-trigger custom-provider-choice"
                                data-size="md"
                                aria-label={t("usageReadout.useAs", { path: field().path })}
                                disabled={busy()}
                              >
                                <span class="custom-provider-choice-text custom-provider-mono">{field().path}</span>
                                <span class="custom-provider-usage-number">
                                  {format.number(field().value, { maximumFractionDigits: 6 })}
                                </span>
                                <span class="ui-select-trigger-icon">
                                  <ChevronsUpDown aria-hidden="true" />
                                </span>
                              </DropdownMenu.Trigger>
                              <DropdownMenu.Portal mount={mount() ?? document.body}>
                                <DropdownMenu.Content>
                                  <For each={CUSTOM_PROVIDER_USAGE_AMOUNTS}>
                                    {(amount) => (
                                      <DropdownMenu.Item onSelect={() => setPath(amount, field().path)}>
                                        {t(CUSTOM_PROVIDER_USAGE_AMOUNT_TEXT[amount])}
                                      </DropdownMenu.Item>
                                    )}
                                  </For>
                                </DropdownMenu.Content>
                              </DropdownMenu.Portal>
                            </DropdownMenu.Root>
                          )}
                        </For>
                      </div>
                    )}
                  </Show>
                  <div class="custom-provider-usage-paths">
                    <For each={CUSTOM_PROVIDER_USAGE_AMOUNTS}>
                      {(amount) => (
                        <Field
                          label={t(CUSTOM_PROVIDER_USAGE_AMOUNT_TEXT[amount])}
                          description={amount === "remaining" ? t("usageReadout.remainingHint") : undefined}
                          error={pathError(amount)}
                        >
                          <Input
                            class="custom-provider-mono"
                            value={draft.paths[amount]}
                            onValueChange={(value) => setPath(amount, value)}
                            placeholder={PATH_PLACEHOLDER[amount]}
                            autocomplete="off"
                            spellcheck={false}
                            maxlength={CUSTOM_PROVIDER_USAGE_LIMITS.path}
                            disabled={busy()}
                          />
                        </Field>
                      )}
                    </For>
                  </div>
                </section>
                <div class="custom-provider-usage-pair">
                  <Field label={t("usageReadout.unit")} description={t("usageReadout.unitHint")}>
                    <Input
                      value={draft.unit}
                      onValueChange={(value) =>
                        setDraft((state) => {
                          state.unit = value;
                        })
                      }
                      placeholder={UNIT_PLACEHOLDER}
                      autocomplete="off"
                      spellcheck={false}
                      maxlength={CUSTOM_PROVIDER_USAGE_LIMITS.unit}
                      disabled={busy()}
                    />
                  </Field>
                  <Field
                    label={t("usageReadout.divideBy")}
                    description={t("usageReadout.divideByHint")}
                    error={errorText(shown()?.divideBy)}
                  >
                    <Input
                      value={draft.divideBy}
                      onValueChange={(value) =>
                        setDraft((state) => {
                          state.divideBy = value;
                        })
                      }
                      placeholder={DIVIDE_BY_PLACEHOLDER}
                      inputmode="decimal"
                      autocomplete="off"
                      maxlength={16}
                      disabled={busy()}
                    />
                  </Field>
                </div>
                <Field label={t("usageReadout.label")} description={t("usageReadout.labelHint")}>
                  <Input
                    value={draft.label}
                    onValueChange={(value) =>
                      setDraft((state) => {
                        state.label = value;
                      })
                    }
                    placeholder={provider()?.name ?? ""}
                    maxlength={CUSTOM_PROVIDER_USAGE_LIMITS.label}
                    disabled={busy()}
                  />
                </Field>
              </div>
              <footer class="custom-provider-actions">
                <Show when={failure()}>
                  {(message) => (
                    <Text class="custom-provider-submit-error" tone="danger" variant="caption" role="alert">
                      {message()}
                    </Text>
                  )}
                </Show>
                <Button
                  type="submit"
                  variant="default"
                  loading={running() === "save"}
                  loadingLabel={t("common.saving")}
                  disabled={busy()}
                >
                  {t("common.save")}
                </Button>
                <Show when={provider()?.usageReadout}>
                  <Button
                    type="button"
                    variant="destructive-ghost"
                    size="sm"
                    loading={running() === "remove"}
                    disabled={busy()}
                    onClick={remove}
                  >
                    <Trash2 aria-hidden="true" />
                    {t("usageReadout.remove")}
                  </Button>
                </Show>
              </footer>
            </form>
          </Dialog.Content>
        </Dialog.Overlay>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
