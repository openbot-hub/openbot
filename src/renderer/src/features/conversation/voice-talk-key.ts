import {
  defaultTalkKey,
  type KeyLayout,
  parseTalkKey,
  sameTalkKey,
  serializeTalkKey,
  type TalkKey,
  type TalkKeyBinding,
  type TalkKeyPlatform,
} from "@openbot/ui/features/conversation/talk-key";
import { createSignal } from "solid-js";
import { createShortcutPreference, currentDevicePlatform } from "../../send-shortcut-preference";

function talkPreference(key: string) {
  return createShortcutPreference(
    key,
    parseTalkKey,
    (key) => (key === null ? null : serializeTalkKey(key)),
    import.meta.hot,
  );
}
const preferences = {
  voice: talkPreference("openbot:voice-talk-key"),
  glide: talkPreference("openbot:glide-talk-key"),
};
const [keyLayout, setKeyLayout] = createSignal<KeyLayout | undefined>(undefined);
let layoutAsked = false;

function askKeyLayout(): void {
  if (layoutAsked || !("keyboard" in navigator)) return;
  layoutAsked = true;
  const keyboard = navigator.keyboard;
  if (typeof keyboard !== "object" || keyboard === null || !("getLayoutMap" in keyboard)) return;
  const getLayoutMap = keyboard.getLayoutMap;
  if (typeof getLayoutMap !== "function") return;
  Promise.resolve(getLayoutMap.call(keyboard))
    .then((map: unknown) => {
      if (typeof map !== "object" || map === null || !("get" in map)) return;
      const get = map.get;
      if (typeof get !== "function") return;
      setKeyLayout(() => (code: string) => {
        const character = get.call(map, code);
        return typeof character === "string" && character.length > 0 ? character : undefined;
      });
    })
    .catch(() => undefined);
}

export function useVoiceTalkKey(
  appPlatform?: () => TalkKeyPlatform | undefined,
  scope: keyof typeof preferences = "voice",
): () => TalkKeyBinding {
  askKeyLayout();
  return () => {
    const platform = appPlatform?.() ?? currentDevicePlatform();
    return { key: preferences[scope].mode() ?? defaultTalkKey(platform), platform, layout: keyLayout() };
  };
}

export function setVoiceTalkKey(
  key: TalkKey | null,
  platform: TalkKeyPlatform,
  scope: keyof typeof preferences = "voice",
): void {
  const saved = key && !sameTalkKey(key, defaultTalkKey(platform)) ? key : null;
  preferences[scope].save(saved);
}
