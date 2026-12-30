import { createEffect, createSignal, onSettled } from "solid-js";
import { usePlatform } from "../../platform";
import { useVoiceTalkKey } from "../conversation/voice-talk-key";
import { wisperPort } from "./wisper-port";
import { wisperPreferences, wisperRecordingTalkKey } from "./wisper-preference";

const [wisperAvailable, setWisperAvailable] = createSignal(true);

export function isWisperAvailable(): boolean {
  return wisperAvailable();
}

export function WisperHost(props: { onOpenSettings: () => void }) {
  if (!window.openbot?.wisper) return null;
  const port = wisperPort().wisper;
  const platform = usePlatform();
  const talkKey = useVoiceTalkKey(undefined, "wisper");
  let generation = 0;

  createEffect(
    () => {
      if (!platform.appInfoLoadedFromHost()) return undefined;
      const prefs = wisperPreferences();
      if (!prefs.enabled || wisperRecordingTalkKey()) return null;
      return {
        talkKey: talkKey().key,
        mode: prefs.mode,
        overlayStyle: prefs.overlayStyle,
        idleBehavior: prefs.idleBehavior,
        doneHoldMs: prefs.doneHoldMs,
        keepMicWarm: prefs.keepMicWarm,
        pressEnter: prefs.pressEnter,
        keepInClipboard: prefs.keepInClipboard,
      };
    },
    (config) => {
      if (config === undefined) return;
      const request = ++generation;
      void port
        .configure(config)
        .then((available) => {
          if (request === generation) setWisperAvailable(available);
        })
        .catch(() => {
          if (request === generation) setWisperAvailable(false);
        });
    },
  );

  onSettled(() => {
    const unsubscribe = port.onOpenSettingsEvent(() => props.onOpenSettings());
    return () => {
      generation++;
      unsubscribe();
      void port.configure(null).catch(() => undefined);
    };
  });

  return null;
}
