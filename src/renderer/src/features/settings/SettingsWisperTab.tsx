import {
  type AppInfo,
  AUTOMATIC_VOICE_LANGUAGE,
  type ComputerUseState,
  isLocalVoiceModelId,
  type MacPermissionId,
  type MicrophoneAccess,
  VOICE_MODELS,
  type VoiceModelId,
  WISPER_DONE_HOLD_MS,
  WISPER_IDLE_BEHAVIORS,
  WISPER_MODES,
  WISPER_OVERLAY_STYLES,
  type WisperDoneHoldMs,
  type WisperIdleBehavior,
  type WisperMode,
  type WisperOverlayStyle,
} from "@openbot/contracts/ipc";
import { tinyAsrBytesForLanguages } from "@openbot/contracts/tinyasr-models";
import type { AppTextKey } from "@openbot/i18n";
import {
  Button,
  ChevronsUpDown,
  Item,
  ItemActions,
  ItemContent,
  ItemDescription,
  ItemGroup,
  ItemTitle,
  Mic,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
  SettingsSection,
  SwitchField,
} from "@openbot/ui";
import { type TalkKeyBinding, type TalkKeySymbol, talkKeyParts } from "@openbot/ui/features/conversation/talk-key";
import { TalkKeyRecorder } from "@openbot/ui/features/settings/TalkKeyRecorder";
import { useText } from "@openbot/ui/text";
import { prefersReducedMotion } from "@openbot/ui/utils";
import type { JSX } from "@solidjs/web";
import { createMemo, createSignal, createUniqueId, For, onCleanup, onSettled, Show } from "solid-js";
import { MacPermissionRow, PermissionRow } from "../computer-use/ComputerUseSetup";
import { computerUsePort } from "../computer-use/computer-use-port";
import { defaultScopeTalkKey, setVoiceTalkKey, useVoiceTalkKey } from "../conversation/voice-talk-key";
import { screenAskPort } from "../screen-ask/screen-ask-port";
import { wisperShortcutStatus } from "../wisper/WisperHost";
import { type WisperDoneStyle, WisperPill, type WisperPillHandle, type WisperPillPhase } from "../wisper/WisperPill";
import {
  changeWisperPreferences,
  setWisperRecordingTalkKey,
  wisperPreferences,
  wisperRecordingTalkKey,
} from "../wisper/wisper-preference";
import type { SettingsVoiceStore } from "./settings-voice-store";
import { VoiceLanguagesDialog } from "./VoiceLanguagesDialog";
import { type ModelState, VoiceModelSheet } from "./VoiceModelPicker";
import { defaultPreferredLanguages, listenModel, modelFullName } from "./voice-model-catalog";

const MODE_CHOICES: string[] = [...WISPER_MODES];
const STYLE_CHOICES: string[] = [...WISPER_OVERLAY_STYLES];
const IDLE_CHOICES: string[] = [...WISPER_IDLE_BEHAVIORS];
const DONE_HOLD_CHOICES: string[] = WISPER_DONE_HOLD_MS.map(String);

const MODE_LABEL = {
  hold: "settings.wisper.mode.hold",
  toggle: "settings.wisper.mode.toggle",
} as const satisfies Record<WisperMode, AppTextKey>;

const STYLE_LABEL = {
  full: "settings.wisper.overlayStyle.full",
  minimal: "settings.wisper.overlayStyle.minimal",
} as const satisfies Record<WisperOverlayStyle, AppTextKey>;

const IDLE_LABEL = {
  ambient: "settings.wisper.idleBehavior.ambient",
  hide: "settings.wisper.idleBehavior.hide",
} as const satisfies Record<WisperIdleBehavior, AppTextKey>;

function wisperMode(value: string): WisperMode {
  return WISPER_MODES.find((candidate) => candidate === value) ?? "hold";
}

function wisperOverlayStyle(value: string): WisperOverlayStyle {
  return WISPER_OVERLAY_STYLES.find((candidate) => candidate === value) ?? "full";
}

function wisperIdleBehavior(value: string): WisperIdleBehavior {
  return WISPER_IDLE_BEHAVIORS.find((candidate) => candidate === value) ?? "hide";
}

function wisperDoneHoldMs(value: string): WisperDoneHoldMs {
  const numeric = Number(value);
  return WISPER_DONE_HOLD_MS.find((candidate) => candidate === numeric) ?? 1500;
}

function WisperSelect(props: {
  value: string;
  choices: string[];
  text: (value: string) => string;
  label: string;
  mount: HTMLElement | undefined;
  onChange: (value: string) => void;
}): JSX.Element {
  return (
    <Select<string>
      class="settings-modal-select"
      options={props.choices}
      value={props.value}
      onChange={(value) => {
        if (value && value !== props.value) props.onChange(value);
      }}
      placement="bottom-end"
      sameWidth={false}
      itemComponent={(item) => <SelectItem item={item.item}>{props.text(item.item.rawValue)}</SelectItem>}
    >
      <SelectTrigger size="sm" aria-label={props.label}>
        <SelectValue<string>>{(state) => props.text(state.selectedOption() ?? props.value)}</SelectValue>
      </SelectTrigger>
      <SelectContent mount={props.mount} />
    </Select>
  );
}

function WisperPermissions(): JSX.Element {
  const { t } = useText();
  const [permissions, setPermissions] = createSignal<ComputerUseState["permissions"]>([]);
  const [microphone, setMicrophone] = createSignal<MicrophoneAccess>("unknown");
  const [busy, setBusy] = createSignal<MacPermissionId | "microphone" | null>(null);
  let disposed = false;

  const accessibilityPermissions = createMemo(() =>
    permissions().filter((permission) => permission.id === "accessibility"),
  );

  function show(state: ComputerUseState): void {
    if (!disposed) setPermissions(state.permissions);
  }
  function showMicrophone(access: MicrophoneAccess): void {
    if (!disposed) setMicrophone(access);
  }
  function load(): void {
    void computerUsePort()
      .computerUse.getState()
      .then(show, () => undefined);
    void screenAskPort()
      .screenAsk.microphoneAccess()
      .then(showMicrophone, () => undefined);
  }
  async function runBusy(permission: MacPermissionId | "microphone"): Promise<void> {
    if (busy()) return;
    setBusy(permission);
    try {
      if (permission === "microphone") {
        showMicrophone(await screenAskPort().screenAsk.requestMicrophone());
      } else {
        show(await computerUsePort().computerUse.openPermissionPane(permission));
      }
    } catch {
      load();
    } finally {
      if (!disposed) setBusy(null);
    }
  }
  window.addEventListener("focus", load);
  onSettled(load);
  onCleanup(() => {
    disposed = true;
    window.removeEventListener("focus", load);
  });

  return (
    <SettingsSection
      data-settings-row="settings.wisper.permissions.title"
      title={t("settings.wisper.permissions.title")}
      description={t("settings.wisper.permissions.description")}
    >
      <ItemGroup class="settings-modal-card computer-use-card computer-use-permission-list">
        <For each={accessibilityPermissions()}>
          {(permission) => (
            <MacPermissionRow
              permission={permission}
              busy={busy() === permission.id}
              disabled={busy() !== null}
              stillMissing={false}
              onOpen={(id) => void runBusy(id)}
            />
          )}
        </For>
        <PermissionRow
          icon={Mic}
          title={t("settings.wisper.microphone.title")}
          description={t("settings.wisper.microphone.description")}
          granted={microphone() === "granted"}
          busy={busy() === "microphone"}
          disabled={busy() !== null}
          onOpen={() => void runBusy("microphone")}
        />
      </ItemGroup>
    </SettingsSection>
  );
}

function WisperOverlayPreview(props: { overlayStyle: WisperOverlayStyle }): JSX.Element {
  const { t } = useText();
  let handle: WisperPillHandle | undefined;
  const [phase, setPhase] = createSignal<WisperPillPhase>("recording");
  const [taps, setTaps] = createSignal(0);
  const [barrelRoll, setBarrelRoll] = createSignal(false);
  const [doneStyle, setDoneStyle] = createSignal<WisperDoneStyle>("normal");

  function cyclePreview(): void {
    const nextTaps = taps() + 1;
    setTaps(nextTaps);
    if (nextTaps >= 5) {
      setTaps(0);
      setPhase("done");
      setDoneStyle("fast");
      setBarrelRoll(false);
      requestAnimationFrame(() => setBarrelRoll(true));
      return;
    }
    setDoneStyle("normal");
    setBarrelRoll(false);
    setPhase((prev) => (prev === "recording" ? "transcribing" : prev === "transcribing" ? "done" : "recording"));
  }

  onSettled(() => {
    if (prefersReducedMotion()) {
      handle?.sample({ level: 0.45 });
      return;
    }
    let frame: number | undefined;
    let time = 0;
    const bands = new Float32Array(9);
    const step = () => {
      frame = requestAnimationFrame(step);
      time += 0.045;
      const speechEnvelope = 0.2 + 0.52 * Math.max(0, Math.sin(time * 1.15) * 0.7 + Math.sin(time * 2.7) * 0.3);
      for (let index = 0; index < bands.length; index += 1) {
        bands[index] = Math.max(
          0.05,
          Math.min(0.9, speechEnvelope * (0.65 + 0.35 * Math.sin(time * 2.4 - index * 0.65))),
        );
      }
      handle?.sample({ level: speechEnvelope, bands });
    };
    frame = requestAnimationFrame(step);
    return () => {
      if (frame !== undefined) cancelAnimationFrame(frame);
    };
  });

  return (
    <div class="settings-wisper-preview">
      <Button
        variant="ghost"
        class="settings-wisper-preview-trigger"
        aria-label={t("settings.wisper.overlayStyle.title")}
        onClick={cyclePreview}
      >
        <WisperPill
          phase={phase()}
          overlayStyle={props.overlayStyle}
          elapsedSeconds={2.4}
          wpm={doneStyle() === "fast" ? 212 : 142}
          doneStyle={doneStyle()}
          barrelRoll={barrelRoll()}
          preview
          onHandle={(next) => {
            handle = next;
          }}
        />
      </Button>
    </div>
  );
}

function WisperModelSection(props: { store: SettingsVoiceStore }): JSX.Element {
  const { t, format } = useText();
  const modelTitleId = createUniqueId();
  const modelButtonId = createUniqueId();
  const [panel, setPanel] = createSignal<"models" | "languages" | null>(null);

  const settings = () => props.store.state.settings;
  const languages = createMemo(
    () => settings()?.preferredLanguages ?? defaultPreferredLanguages([format.locale, ...navigator.languages]),
  );
  const chosenLanguages = () => (props.store.languagesAreAutomatic() ? [] : languages());
  const tinyAsrLanguages = createMemo(() => {
    const saved = settings();
    const base = saved?.preferredLanguages ?? languages();
    const language = saved?.language;
    return ["en", ...base, ...(language && language !== AUTOMATIC_VOICE_LANGUAGE ? [language] : [])];
  });
  const models = createMemo(() =>
    VOICE_MODELS.map((model) => {
      const entry = listenModel(model);
      return model.id === "tinyasr"
        ? { ...entry, bytes: tinyAsrBytesForLanguages(tinyAsrLanguages(), { explicitLanguage: settings()?.language }) }
        : entry;
    }),
  );
  const activeId = () => settings()?.modelId;
  const activeModelName = () => {
    const id = activeId();
    const model = models().find((candidate) => candidate.id === id);
    return model ? modelFullName(model) : "";
  };

  function modelState(id: VoiceModelId): ModelState {
    const status = props.store.state.statuses[id] ?? null;
    const chosen = activeId() === id;
    if (VOICE_MODELS.find((model) => model.id === id)?.kind === "cloud")
      return { phase: null, progress: null, message: null, chosen, needsKey: status?.phase !== "ready" };
    return {
      phase: status?.phase ?? null,
      progress: status?.progress ?? null,
      message: status?.message ?? null,
      chosen,
      needsKey: false,
    };
  }

  return (
    <>
      <SettingsSection title={t("settings.wisper.model.section")}>
        <ItemGroup class="settings-modal-card">
          <Item data-settings-row="settings.wisper.model.title" class="settings-modal-row">
            <ItemContent>
              <ItemTitle id={modelTitleId}>{t("settings.wisper.model.title")}</ItemTitle>
              <ItemDescription>{t("settings.wisper.model.description")}</ItemDescription>
            </ItemContent>
            <ItemActions>
              <Button
                id={modelButtonId}
                class="read-aloud-model-button"
                variant="outline"
                size="sm"
                type="button"
                aria-haspopup="dialog"
                aria-labelledby={`${modelTitleId} ${modelButtonId}`}
                disabled={!settings()}
                onClick={() => setPanel("models")}
              >
                <span class="ui-select-value">{activeModelName()}</span>
                <span class="ui-select-trigger-icon">
                  <ChevronsUpDown aria-hidden="true" />
                </span>
              </Button>
            </ItemActions>
          </Item>
        </ItemGroup>
      </SettingsSection>
      <Show when={panel() === "models"}>
        <VoiceModelSheet<VoiceModelId>
          kind="listen"
          models={models()}
          languages={languages()}
          state={modelState}
          onUse={(id) => {
            props.store.useModel(id);
            setPanel(null);
          }}
          onDownload={(id) => {
            if (isLocalVoiceModelId(id)) props.store.download(id);
          }}
          onCancel={(id) => {
            if (isLocalVoiceModelId(id)) props.store.cancel(id);
          }}
          onRemove={(id) => {
            if (isLocalVoiceModelId(id)) props.store.remove(id);
          }}
          onEditLanguages={() => setPanel("languages")}
          onClose={() => setPanel(null)}
        />
      </Show>
      <Show when={panel() === "languages"}>
        <VoiceLanguagesDialog
          chosen={chosenLanguages()}
          canBeAutomatic={props.store.canBeAutomatic()}
          onChange={(next) => props.store.setPreferredLanguages(next)}
          onClose={() => setPanel("models")}
        />
      </Show>
    </>
  );
}

const TALK_KEY_SYMBOLS: Record<TalkKeySymbol, string> = {
  ctrl: "⌃",
  alt: "⌥",
  shift: "⇧",
  meta: "⌘",
  enter: "↩",
};

function formatTalkKey(binding: TalkKeyBinding, translate: (key: AppTextKey) => string): string {
  const separator = binding.platform === "darwin" ? "" : "+";
  return talkKeyParts(binding)
    .map((part) =>
      "symbol" in part ? TALK_KEY_SYMBOLS[part.symbol] : "text" in part ? translate(part.text) : part.cap,
    )
    .join(separator);
}

export function SettingsWisperTab(props: {
  platform: AppInfo["platform"] | undefined;
  store: SettingsVoiceStore;
  selectMount?: HTMLElement | undefined;
}): JSX.Element {
  const { t, format } = useText();
  const preferences = wisperPreferences;
  const mac = () => props.platform === "darwin";
  const talkKey = useVoiceTalkKey(() => props.platform, "wisper");
  const talkKeyError = () =>
    preferences().enabled && !wisperRecordingTalkKey() && wisperShortcutStatus() === "taken"
      ? t("agent.screenAsk.taken", { shortcut: formatTalkKey(talkKey(), t) })
      : undefined;

  return (
    <>
      <SettingsSection title={t("settings.tab.wisper.title")}>
        <ItemGroup class="settings-modal-card">
          <SwitchField
            data-settings-row="settings.wisper.enable.title"
            checked={preferences().enabled}
            onChange={(enabled) => changeWisperPreferences({ enabled })}
            label={t("settings.wisper.enable.title")}
            description={t("settings.wisper.enable.description")}
          />
          <Item data-settings-row="settings.wisper.talkKey.title" class="settings-modal-row">
            <ItemContent>
              <ItemTitle>{t("settings.wisper.talkKey.title")}</ItemTitle>
              <ItemDescription>{t("settings.wisper.talkKey.description")}</ItemDescription>
            </ItemContent>
            <ItemActions>
              <TalkKeyRecorder
                binding={talkKey()}
                defaultKey={defaultScopeTalkKey(talkKey().platform, "wisper")}
                error={talkKeyError()}
                onChange={(key) => setVoiceTalkKey(key, talkKey().platform, "wisper")}
                onRecordingChange={setWisperRecordingTalkKey}
              />
            </ItemActions>
          </Item>
          <Item data-settings-row="settings.wisper.mode.title" class="settings-modal-row">
            <ItemContent>
              <ItemTitle>{t("settings.wisper.mode.title")}</ItemTitle>
              <ItemDescription>{t("settings.wisper.mode.description")}</ItemDescription>
            </ItemContent>
            <ItemActions>
              <WisperSelect
                value={preferences().mode}
                choices={MODE_CHOICES}
                text={(value) => t(MODE_LABEL[wisperMode(value)])}
                label={t("settings.wisper.mode.title")}
                mount={props.selectMount}
                onChange={(value) => changeWisperPreferences({ mode: wisperMode(value) })}
              />
            </ItemActions>
          </Item>
          <SwitchField
            data-settings-row="settings.wisper.keepMicWarm.title"
            checked={preferences().keepMicWarm}
            onChange={(keepMicWarm) => changeWisperPreferences({ keepMicWarm })}
            label={t("settings.wisper.keepMicWarm.title")}
            description={t("settings.wisper.keepMicWarm.description")}
          />
        </ItemGroup>
      </SettingsSection>

      <Show when={mac()}>
        <WisperPermissions />
      </Show>

      <WisperModelSection store={props.store} />

      <SettingsSection title={t("settings.wisper.overlay.section")}>
        <ItemGroup class="settings-modal-card">
          <WisperOverlayPreview overlayStyle={preferences().overlayStyle} />
          <Item data-settings-row="settings.wisper.overlayStyle.title" class="settings-modal-row">
            <ItemContent>
              <ItemTitle>{t("settings.wisper.overlayStyle.title")}</ItemTitle>
              <ItemDescription>{t("settings.wisper.overlayStyle.description")}</ItemDescription>
            </ItemContent>
            <ItemActions>
              <WisperSelect
                value={preferences().overlayStyle}
                choices={STYLE_CHOICES}
                text={(value) => t(STYLE_LABEL[wisperOverlayStyle(value)])}
                label={t("settings.wisper.overlayStyle.title")}
                mount={props.selectMount}
                onChange={(value) => changeWisperPreferences({ overlayStyle: wisperOverlayStyle(value) })}
              />
            </ItemActions>
          </Item>
          <Item data-settings-row="settings.wisper.idleBehavior.title" class="settings-modal-row">
            <ItemContent>
              <ItemTitle>{t("settings.wisper.idleBehavior.title")}</ItemTitle>
              <ItemDescription>{t("settings.wisper.idleBehavior.description")}</ItemDescription>
            </ItemContent>
            <ItemActions>
              <WisperSelect
                value={preferences().idleBehavior}
                choices={IDLE_CHOICES}
                text={(value) => t(IDLE_LABEL[wisperIdleBehavior(value)])}
                label={t("settings.wisper.idleBehavior.title")}
                mount={props.selectMount}
                onChange={(value) => changeWisperPreferences({ idleBehavior: wisperIdleBehavior(value) })}
              />
            </ItemActions>
          </Item>
          <Item data-settings-row="settings.wisper.doneHold.title" class="settings-modal-row">
            <ItemContent>
              <ItemTitle>{t("settings.wisper.doneHold.title")}</ItemTitle>
              <ItemDescription>{t("settings.wisper.doneHold.description")}</ItemDescription>
            </ItemContent>
            <ItemActions>
              <WisperSelect
                value={String(preferences().doneHoldMs)}
                choices={DONE_HOLD_CHOICES}
                text={(value) =>
                  t("settings.wisper.doneHold.seconds", {
                    seconds: format.number(wisperDoneHoldMs(value) / 1000, { maximumFractionDigits: 1 }),
                  })
                }
                label={t("settings.wisper.doneHold.title")}
                mount={props.selectMount}
                onChange={(value) => changeWisperPreferences({ doneHoldMs: wisperDoneHoldMs(value) })}
              />
            </ItemActions>
          </Item>
          <SwitchField
            data-settings-row="settings.wisper.pressEnter.title"
            checked={preferences().pressEnter}
            onChange={(pressEnter) => changeWisperPreferences({ pressEnter })}
            label={t("settings.wisper.pressEnter.title")}
            description={t("settings.wisper.pressEnter.description")}
          />
          <SwitchField
            data-settings-row="settings.wisper.keepInClipboard.title"
            checked={preferences().keepInClipboard}
            onChange={(keepInClipboard) => changeWisperPreferences({ keepInClipboard })}
            label={t("settings.wisper.keepInClipboard.title")}
            description={t("settings.wisper.keepInClipboard.description")}
          />
        </ItemGroup>
      </SettingsSection>
    </>
  );
}
