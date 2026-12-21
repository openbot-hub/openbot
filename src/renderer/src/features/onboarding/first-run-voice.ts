import { VOICE_MODELS, type VoiceModelStatus } from "@openbot/contracts/ipc";
import { useText } from "@openbot/ui/text";
import { createEffect, createStore } from "solid-js";
import { voicePort } from "../settings/voice-port";

interface FirstRunVoiceState {
  status?: VoiceModelStatus;
  routed: boolean;
  downloading: boolean;
  error: string;
}

export function createFirstRunVoice(active: () => boolean) {
  const { t, errorMessage, sourceText } = useText();
  const [state, setState] = createStore<FirstRunVoiceState>({ routed: false, downloading: false, error: "" });
  const ready = () => state.routed || state.status?.phase === "ready";
  const model = () => VOICE_MODELS.find((candidate) => candidate.id === state.status?.modelId);
  const bytes = () => {
    const choice = model();
    return choice?.kind === "local" && !ready() ? choice.bytes : undefined;
  };
  let generation = 0;
  function setStatus(status: VoiceModelStatus) {
    setState((draft) => {
      draft.status = status;
      draft.error =
        !draft.routed && status.phase === "error"
          ? status.message
            ? sourceText(status.message)
            : t("settings.voice.model.failed")
          : "";
    });
  }
  async function load() {
    const request = ++generation;
    const voice = voicePort().voice;
    setState((draft) => {
      delete draft.status;
      draft.routed = false;
      draft.error = "";
    });
    try {
      const [status, server] = await Promise.all([voice.getModelStatus(), voice.getServer()]);
      if (request !== generation) return;
      setState((draft) => {
        draft.routed = Boolean(server?.routes.dictation);
      });
      setStatus(status);
    } catch (error) {
      if (request === generation)
        setState((draft) => {
          draft.error = errorMessage(error, t("settings.voice.loadFailed"));
        });
    }
  }
  createEffect(active, (enabled) => {
    if (!enabled) return;
    void load();
    const stop = voicePort().voice.onModelStatus((status) => {
      if (status.modelId === state.status?.modelId) setStatus(status);
    });
    return () => {
      generation++;
      stop();
    };
  });

  async function download() {
    const choice = model();
    if (choice?.kind !== "local" || ready() || state.downloading || state.status?.phase === "downloading") return;
    const request = generation;
    setState((draft) => {
      draft.downloading = true;
      draft.error = "";
    });
    try {
      const status = await voicePort().voice.downloadModel({ modelId: choice.id });
      if (request === generation) setStatus(status);
    } catch (error) {
      if (request === generation)
        setState((draft) => {
          draft.status = { modelId: choice.id, phase: "error", message: null, progress: null };
          draft.error = errorMessage(error, t("settings.voice.downloadFailed"));
        });
    } finally {
      if (request === generation)
        setState((draft) => {
          draft.downloading = false;
        });
    }
  }

  async function cancel() {
    const status = state.status;
    if (!status || !state.downloading) return;
    const request = generation;
    try {
      const current = await voicePort().voice.cancelModelDownload({ modelId: status.modelId });
      if (request === generation && state.downloading) setStatus(current);
    } catch (error) {
      if (request !== generation || !state.downloading) return;
      setState((draft) => {
        draft.error = errorMessage(error, t("settings.voice.cancelFailed"));
      });
    }
  }
  return { state, ready, bytes, load, download, cancel };
}
