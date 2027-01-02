import type { OpenBotDesktopApi, VoiceLiveEvent, WhisperLanguage } from "@openbot/contracts/ipc";
import { stopLiveCall } from "@openbot/contracts/live-voice-stop";
import { type GoodbyeWait, voiceCallEnding, waitForGoodbye } from "@openbot/contracts/voice-call-ending";
import { toast } from "@openbot/ui";
import type { VoicePhase } from "@openbot/ui/features/conversation/VoicePill";
import { currentText } from "@openbot/ui/text";
import { createStore, onCleanup } from "solid-js";
import { isCodexMissing } from "../live-voice-fallback";
import { savedVoiceLanguages, saveSpokenLanguage } from "../voice-languages";
import { voiceCaptureError } from "../voice-status";
import { createTalkControl } from "../voice-talk-mode";
import { createLiveMicrophone } from "./live-microphone";
import {
  createSilentMicrophoneNotice,
  LEVEL_INTERVAL_MS,
  type LiveConversationDeps,
  type LiveState,
  type LiveStep,
  loudness,
  quietLevels,
  restartLiveCall,
} from "./live-voice-levels";

const EVENTS_CHANNEL = "oai-events";
const DISCONNECTED_WAIT_MS = 5_000;
const AUDIBLE_REPLY_LEVEL = 0.3;
const REPLY_PAUSE_MS = 400;
const REPLY_CONTINUES_MS = 3_000;

export type SaveLiveLanguage = (language: WhisperLanguage) => Promise<void>;

export type CodexLivePort = Pick<OpenBotDesktopApi["voice"], "startLive" | "stopLive" | "onLiveEvent"> & {
  knowsNoLanguage: () => Promise<boolean>;
  saveLanguage: SaveLiveLanguage;
};

function codexLivePort(): CodexLivePort {
  const { voice } = window.openbot;
  return {
    startLive: async (input, serverId) =>
      voice.startLive({ ...input, languages: await savedVoiceLanguages(voice) }, serverId),
    stopLive: (input) => voice.stopLive(input),
    onLiveEvent: (listener) => voice.onLiveEvent(listener),
    knowsNoLanguage: async () => (await savedVoiceLanguages(voice)).length === 0,
    saveLanguage: (language) => saveSpokenLanguage(voice, language),
  };
}

export function createCodexLiveConversation(
  deps: LiveConversationDeps & {
    keepWords: (words: string) => void;
    port?: CodexLivePort;
    offerLanguage?: ((save: SaveLiveLanguage) => void) | undefined;
    onCodexMissing?: ((muted: boolean) => void) | undefined;
  },
) {
  const port = deps.port ?? codexLivePort();
  const [state, setState] = createStore<LiveState>({
    step: "starting",
    muted: deps.startMuted === true,
    error: null,
    levels: quietLevels(),
  });
  let disposed = false;
  let failed = false;
  let sessionId: string | null = null;
  let heardUser = false;
  let starting = false;
  const endedEarly = new Map<string, string | null>();
  let peer: RTCPeerConnection | undefined;
  let channel: RTCDataChannel | undefined;
  let microphone: MediaStream | undefined;
  let microphoneSender: RTCRtpSender | undefined;
  let context: AudioContext | undefined;
  let microphoneMeter: AnalyserNode | undefined;
  let replyMeter: AnalyserNode | undefined;
  let meterTimer: ReturnType<typeof setInterval> | undefined;
  let disconnectedTimer: ReturnType<typeof setTimeout> | undefined;
  const reply = new Audio();
  reply.autoplay = true;
  let step: LiveStep = "starting";
  let muted = deps.startMuted === true;
  let currentReply: unknown = null;
  let stepAfterReply: LiveStep | null = null;
  let replyHeardAt = Number.NEGATIVE_INFINITY;
  let talkedOverReply = false;
  let silencedUntilQuiet = false;
  let silencedTurn: unknown = null;
  let silenceNextReplyUntil = 0;
  let holding = false;
  let awaitingAgent = false;
  let ending: GoodbyeWait | null = null;
  const silentMicrophone = createSilentMicrophoneNotice({
    microphone: () => microphone,
    error: () => state.error,
    setError: (error) => {
      setState((draft) => {
        draft.error = error;
      });
    },
    heard: () => liveMicrophone.heard(),
    silent: () => liveMicrophone.silent(),
  });
  const liveMicrophone = createLiveMicrophone({
    usable: () => !muted && !ending && !failed && !disposed,
    use: useMicrophone,
    lost: (error) => {
      applyMute(true);
      setState((draft) => {
        draft.error = voiceCaptureError(error);
      });
    },
  });

  function showStep(next: LiveStep): void {
    step = next;
    setState((draft) => {
      draft.step = next;
    });
  }

  function setStep(next: LiveStep): void {
    stepAfterReply = null;
    if (next !== "thinking") awaitingAgent = false;
    showStep(next);
  }

  function replySounds(): boolean {
    return performance.now() - replyHeardAt < REPLY_PAUSE_MS;
  }

  function replyAudible(): boolean {
    return !reply.muted && replySounds();
  }

  function setReplyMuted(next: boolean): void {
    silencedUntilQuiet = false;
    reply.muted = next;
  }

  function unmuteAfterSound(): void {
    if (reply.muted && replySounds()) silencedUntilQuiet = true;
    else setReplyMuted(false);
  }

  function silencesNextReply(): boolean {
    return performance.now() < silenceNextReplyUntil;
  }

  function setStepAfterReply(next: LiveStep): void {
    if (step === "speaking" && replyAudible()) stepAfterReply = next;
    else setStep(next);
  }

  function followReplySound(samples: Float32Array<ArrayBuffer>): void {
    if (replyMeter && loudness(replyMeter, samples) >= AUDIBLE_REPLY_LEVEL) replyHeardAt = performance.now();
    if (silencedUntilQuiet && !replySounds()) setReplyMuted(false);
    if (stepAfterReply) {
      if (!replyAudible()) setStep(stepAfterReply);
    } else if ((step === "listening" || step === "thinking") && replyAudible()) {
      stepAfterReply = step;
      showStep("speaking");
    }
  }

  function stopCall(call: string): void {
    void stopLiveCall(
      () => port.stopLive({ sessionId: call }),
      (words) => {
        deps.keepWords(words);
        toast.info(currentText().t("conversation.voice.wordsKept"), { id: `codex-live-kept-${call}` });
      },
    );
  }

  const endedToastId = `codex-live-ended-${deps.serverId}-${deps.agentId}`;

  function fail(message: string | null): void {
    failed = true;
    release();
    setStep("listening");
    muted = true;
    setState((draft) => {
      draft.muted = true;
      draft.error = message;
      draft.levels = quietLevels();
    });
  }

  function failEnded(error: string | null): void {
    if (ending) {
      deps.end();
      return;
    }
    const { t, errorMessage } = currentText();
    fail(null);
    toast.error(
      error ? errorMessage(new Error(error), t("error.voice.live.disconnected")) : t("error.voice.live.disconnected"),
      { id: endedToastId },
    );
  }

  function stopDisconnectedWait(): void {
    clearTimeout(disconnectedTimer);
    disconnectedTimer = undefined;
  }

  function watchConnection(connection: RTCPeerConnection): void {
    connection.addEventListener("connectionstatechange", () => {
      if (peer !== connection) return;
      stopDisconnectedWait();
      const connectionLost = () => failEnded(currentText().t("error.voice.live.connectionLost"));
      if (connection.connectionState === "failed") connectionLost();
      else if (connection.connectionState === "disconnected")
        disconnectedTimer = setTimeout(connectionLost, DISCONNECTED_WAIT_MS);
    });
  }

  const stopEvents = port.onLiveEvent((event: VoiceLiveEvent) => {
    if (disposed) return;
    if (event.sessionId !== sessionId) {
      if (event.type === "ended" && starting) endedEarly.set(event.sessionId, event.error);
      return;
    }
    if (event.type === "ended") {
      sessionId = null;
      stopCall(event.sessionId);
      failEnded(event.error);
      return;
    }
    if (event.type === "transcript" && event.role === "user") {
      if (event.text.trim()) heardUser = true;
      if (event.final) endWhenAsked(event.text);
    }
  });

  function endWhenAsked(heard: string): void {
    if (ending || !voiceCallEnding(heard, deps.agentName())) return;
    ending = waitForGoodbye(deps.end, step === "speaking" && currentReply !== null);
    updateMicrophone();
  }

  function updateMicrophone(): void {
    for (const track of microphone?.getAudioTracks() ?? []) track.enabled = !muted && !ending;
  }

  async function useMicrophone(stream: MediaStream): Promise<void> {
    microphone = stream;
    updateMicrophone();
    microphoneMeter = meter(stream);
    await microphoneSender?.replaceTrack(stream.getAudioTracks()[0] ?? null);
  }

  function onModelEvent(data: unknown): void {
    if (typeof data !== "string") return;
    let event: unknown;
    try {
      event = JSON.parse(data);
    } catch {
      return;
    }
    if (typeof event !== "object" || event === null || !("type" in event)) return;
    if (event.type === "delegation.created") {
      awaitingAgent = true;
      if ((step !== "speaking" || stepAfterReply) && silenceNextReplyUntil !== Number.POSITIVE_INFINITY)
        setStepAfterReply("thinking");
      return;
    }
    if (!("turn" in event)) return;
    const turn = event.turn;
    if (typeof turn !== "object" || turn === null || !("id" in turn) || !("role" in turn)) return;
    if (event.type === "turn.created" && turn.role === "user") {
      silenceNextReplyUntil = 0;
      holding = false;
      talkedOverReply = true;
      if (silencedTurn === null) unmuteAfterSound();
      setStepAfterReply("listening");
    } else if (event.type === "turn.done" && turn.role === "user") {
      if (silenceNextReplyUntil > 0)
        silenceNextReplyUntil = Math.max(silenceNextReplyUntil, performance.now() + REPLY_CONTINUES_MS);
      else if (step !== "speaking" || stepAfterReply) setStepAfterReply("thinking");
    } else if (event.type === "turn.created" && turn.role === "assistant") {
      ending?.replyStarted();
      currentReply = turn.id;
      talkedOverReply = false;
      const silenced = silencesNextReply();
      silenceNextReplyUntil = 0;
      if (silenced) {
        silencedTurn = turn.id;
        return;
      }
      if (silencedTurn === null && !holding) setReplyMuted(false);
      setStep("speaking");
    } else if (event.type === "turn.done" && turn.role === "assistant") {
      const isCurrentReply = turn.id === currentReply;
      if (isCurrentReply) {
        ending?.replyDone();
        currentReply = null;
      }
      if (silencedTurn === turn.id) {
        silencedTurn = null;
        if (!silencesNextReply()) unmuteAfterSound();
        return;
      }
      if (isCurrentReply && step === "speaking" && !stepAfterReply) setStepAfterReply("listening");
    }
  }

  function startMeter(): void {
    const samples = new Float32Array(512);
    meterTimer = setInterval(() => {
      followReplySound(samples);
      const analyser = step === "speaking" && !holding ? replyMeter : microphoneMeter;
      const level = analyser && !(step !== "speaking" && muted) ? loudness(analyser, samples) : 0;
      if (
        analyser &&
        analyser === microphoneMeter &&
        !muted &&
        !ending &&
        !liveMicrophone.opening() &&
        context?.state === "running"
      )
        silentMicrophone.listen(samples, { holding: talk.push(), countsSilence: step === "listening" });
      setState((draft) => {
        draft.levels = [...draft.levels.slice(1), level];
      });
    }, LEVEL_INTERVAL_MS);
  }

  function meter(stream: MediaStream): AnalyserNode | undefined {
    if (!context) return undefined;
    const analyser = context.createAnalyser();
    analyser.fftSize = 512;
    context.createMediaStreamSource(stream).connect(analyser);
    return analyser;
  }

  async function start(): Promise<void> {
    failed = false;
    currentReply = null;
    silencedTurn = null;
    silenceNextReplyUntil = 0;
    holding = false;
    talkedOverReply = false;
    replyHeardAt = Number.NEGATIVE_INFINITY;
    setReplyMuted(false);
    try {
      microphone = await liveMicrophone.open();
    } catch (error) {
      if (!disposed) fail(voiceCaptureError(error));
      return;
    }
    if (disposed) {
      release();
      return;
    }
    updateMicrophone();
    try {
      context = new AudioContext();
      microphoneMeter = meter(microphone);
      peer = new RTCPeerConnection();
      watchConnection(peer);
      for (const track of microphone.getAudioTracks()) microphoneSender = peer.addTrack(track, microphone);
      peer.addEventListener("track", (event) => {
        const [stream] = event.streams;
        if (!stream) return;
        reply.srcObject = stream;
        replyMeter = meter(stream);
      });
      channel = peer.createDataChannel(EVENTS_CHANNEL);
      channel.addEventListener("message", (event) => onModelEvent(event.data));
      const offer = await peer.createOffer();
      await peer.setLocalDescription(offer);
      if (!offer.sdp) throw new Error(currentText().t("conversation.voice.error"));
      starting = true;
      endedEarly.clear();
      const thread = deps.taskId === null ? {} : { taskId: deps.taskId };
      const session = await port
        .startLive({ agentId: deps.agentId, sdp: offer.sdp, ...thread }, deps.serverId)
        .finally(() => {
          starting = false;
        });
      if (disposed) {
        stopCall(session.sessionId);
        return;
      }
      if (endedEarly.has(session.sessionId)) {
        failEnded(endedEarly.get(session.sessionId) ?? null);
        endedEarly.clear();
        return;
      }
      endedEarly.clear();
      sessionId = session.sessionId;
      await peer.setRemoteDescription({ type: "answer", sdp: session.sdp });
      startMeter();
      setStep("listening");
    } catch (error) {
      if (disposed) return;
      if (deps.onCodexMissing && isCodexMissing(error)) {
        const wasMuted = muted;
        fail(null);
        deps.onCodexMissing(wasMuted);
        return;
      }
      const { t, errorMessage } = currentText();
      fail(errorMessage(error, t("conversation.voice.error")));
    }
  }

  function release(): void {
    silentMicrophone.reset();
    ending?.cancel();
    ending = null;
    if (meterTimer) clearInterval(meterTimer);
    meterTimer = undefined;
    stopDisconnectedWait();
    if (sessionId) stopCall(sessionId);
    sessionId = null;
    channel?.close();
    channel = undefined;
    peer?.close();
    peer = undefined;
    liveMicrophone.release();
    microphoneSender = undefined;
    microphone = undefined;
    microphoneMeter = undefined;
    replyMeter = undefined;
    void context?.close().catch(() => undefined);
    context = undefined;
    reply.srcObject = null;
  }

  const talk = createTalkControl({
    muted: () => muted,
    applyMute,
    toggleMute: () => applyMute(!muted),
    modeChanged: () => endHold(false),
    pressed() {
      holdReply();
      if (muted) applyMute(false);
    },
    released(cancelled) {
      endHold(!cancelled);
      const heldInSilence = !cancelled && silentMicrophone.heldInSilence();
      if (!muted) applyMute(true);
      if (heldInSilence) {
        silentMicrophone.show();
        liveMicrophone.replaceAtUnmute();
      }
    },
  });

  function holdReply(): void {
    if (silenceNextReplyUntil !== Number.POSITIVE_INFINITY) silenceNextReplyUntil = 0;
    if (step !== "speaking" && (step !== "thinking" || awaitingAgent)) return;
    holding = true;
    talkedOverReply = false;
    setReplyMuted(true);
  }

  function endHold(stopReply: boolean): void {
    if (!holding) return;
    holding = false;
    if (stopReply && !(step === "thinking" && awaitingAgent)) interrupt();
    if (silencedTurn === null && !silencesNextReply()) setReplyMuted(false);
  }

  function applyMute(disableInput: boolean): void {
    muted = disableInput;
    silentMicrophone.reset();
    updateMicrophone();
    setState((draft) => {
      draft.muted = disableInput;
    });
    if (muted) liveMicrophone.pause();
    else if (liveMicrophone.resume())
      setState((draft) => {
        draft.error = null;
      });
    if (!muted && failed && !disposed) {
      failed = false;
      toast.dismiss(endedToastId);
      setState((draft) => {
        draft.error = null;
      });
      setStep("starting");
      void restartLiveCall(deps, { disposed: () => disposed, muted: () => muted, start });
    }
  }

  function interrupt(): void {
    if (ending) {
      deps.end();
      return;
    }
    if (step !== "speaking" && step !== "thinking") return;
    if (step === "thinking") silenceNextReplyUntil = Number.POSITIVE_INFINITY;
    else {
      silencedTurn = currentReply;
      if (talkedOverReply) silenceNextReplyUntil = performance.now() + REPLY_CONTINUES_MS;
    }
    setReplyMuted(true);
    setStep("listening");
  }

  async function offerLanguage(): Promise<void> {
    if (heardUser && deps.offerLanguage && (await port.knowsNoLanguage())) deps.offerLanguage(port.saveLanguage);
  }

  function dispose(): void {
    if (disposed) return;
    disposed = true;
    void offerLanguage();
    toast.dismiss(endedToastId);
    stopEvents();
    release();
  }
  onCleanup(dispose);

  void start();

  const phase = (): VoicePhase => state.step;
  return {
    phase,
    muted: () => state.muted,
    ...talk.actions,
    error: () => state.error,
    downloadProgress: () => null,
    levels: () => state.levels,
    interrupt,
  };
}
