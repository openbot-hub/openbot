import { createContext } from "solid-js";

export const AppShortcutContext = createContext<(event: KeyboardEvent) => boolean>(() => false);
