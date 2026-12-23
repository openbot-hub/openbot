import { createRequire } from "node:module";
import type { GlobalShortcutKey } from "@openbot/contracts/ipc";
import { createOpenBotLogger, toLogValue } from "@openbot/logging";
import type * as Koffi from "koffi";
import { LAYOUT_INDEPENDENT_KEY_CODES } from "./mac-hotkey-probe";

const logger = createOpenBotLogger("shortcut-key-state");
const requireModule = createRequire(import.meta.url);

const APPLICATION_SERVICES_PATH = "/System/Library/Frameworks/ApplicationServices.framework/ApplicationServices";
const COMBINED_SESSION_STATE = 0;
const EVENT_FLAGS = { shift: 1 << 17, ctrl: 1 << 18, alt: 1 << 19, meta: 1 << 20 } as const;
const WINDOWS_MODIFIER_KEYS = { shift: [0x10], ctrl: [0x11], alt: [0x12], meta: [0x5b, 0x5c] } as const;
const WINDOWS_KEYS: ReadonlyMap<string, number> = new Map([
  ["Tab", 0x09],
  ["Escape", 0x1b],
  ["Space", 0x20],
  ["ArrowLeft", 0x25],
  ["ArrowUp", 0x26],
  ["ArrowRight", 0x27],
  ["ArrowDown", 0x28],
]);
const WINDOWS_F1 = 0x70;
const MODIFIERS = ["shift", "ctrl", "alt", "meta"] as const;

type Modifier = (typeof MODIFIERS)[number];

interface KeyStates {
  modifierDown: (modifier: Modifier) => boolean;
  keyDown: (code: string) => boolean;
}

export type ShortcutHold = () => boolean;

let keyStates: KeyStates | null = null;

function macKeyStates(): KeyStates {
  const koffi: typeof Koffi = requireModule("koffi");
  const library = koffi.load(APPLICATION_SERVICES_PATH);
  const keyState = library.func("bool CGEventSourceKeyState(int32_t state, uint16_t key)");
  const flagsState = library.func("uint64_t CGEventSourceFlagsState(int32_t state)");
  return {
    modifierDown: (modifier) => (Number(flagsState(COMBINED_SESSION_STATE)) & EVENT_FLAGS[modifier]) !== 0,
    keyDown(code) {
      const key = LAYOUT_INDEPENDENT_KEY_CODES.get(code);
      return key !== undefined && Boolean(keyState(COMBINED_SESSION_STATE, key));
    },
  };
}

function windowsKey(code: string): number | undefined {
  const functionKey = /^F(\d+)$/.exec(code);
  if (functionKey) return WINDOWS_F1 + Number(functionKey[1]) - 1;
  const character = /^(?:Key|Digit)([A-Z0-9])$/.exec(code);
  return character?.[1]?.charCodeAt(0) ?? WINDOWS_KEYS.get(code);
}

function windowsKeyStates(): KeyStates {
  const koffi: typeof Koffi = requireModule("koffi");
  const keyState = koffi.load("user32.dll").func("int16_t __stdcall GetAsyncKeyState(int key)");
  const down = (key: number) => Number(keyState(key)) < 0;
  return {
    modifierDown: (modifier) => WINDOWS_MODIFIER_KEYS[modifier].some(down),
    keyDown(code) {
      const key = windowsKey(code);
      return key !== undefined && down(key);
    },
  };
}

function readKeyStates(): KeyStates | null {
  if (process.platform === "darwin") keyStates ??= macKeyStates();
  else if (process.platform === "win32") keyStates ??= windowsKeyStates();
  return keyStates;
}

export function holdShortcut(shortcut: GlobalShortcutKey): ShortcutHold | null {
  try {
    const states = readKeyStates();
    if (!states) return null;
    const modifiers = MODIFIERS.filter((modifier) => shortcut[modifier]);
    const readsKey = states.keyDown(shortcut.code);
    if (!readsKey && modifiers.length === 0) return null;
    const held = () => modifiers.every(states.modifierDown) && (!readsKey || states.keyDown(shortcut.code));
    return held() ? held : null;
  } catch (error) {
    logger.warn("Unable to read whether the Glide shortcut is held:", toLogValue(error));
    return null;
  }
}
