import { createRequire } from "node:module";
import { createOpenBotLogger, toLogValue } from "@openbot/logging";
import type * as Koffi from "koffi";

const logger = createOpenBotLogger("linux-x11-compositor");
const requireModule = createRequire(import.meta.url);
const OWNER_EVENTS = 1 | 2 | 4;
const POLL_MS = 500;
const SETTLE_MS = 2_000;

export interface X11Compositor {
  readonly running: boolean;
  readonly runningNow: boolean;
  onChange(listener: () => void): void;
  dispose(): void;
}

export function watchX11Compositor(): X11Compositor | null {
  try {
    return openWatch();
  } catch (error) {
    logger.warn("Unable to watch the X11 compositor:", toLogValue(error));
    return null;
  }
}

function openWatch(): X11Compositor {
  const koffi: typeof Koffi = requireModule("koffi");
  const x = koffi.load("libX11.so.6");
  const fixes = koffi.load("libXfixes.so.3");
  const open = x.func("void *XOpenDisplay(const char *)");
  const close = x.func("int XCloseDisplay(void *)");
  const rootOf = x.func("unsigned long XDefaultRootWindow(void *)");
  const screenOf = x.func("int XDefaultScreen(void *)");
  const atomOf = x.func("unsigned long XInternAtom(void *, const char *, int)");
  const ownerOf = x.func("unsigned long XGetSelectionOwner(void *, unsigned long)");
  const pending = x.func("int XPending(void *)");
  const next = x.func("int XNextEvent(void *, void *)");
  const query = fixes.func("int XFixesQueryExtension(void *, _Out_ int *, _Out_ int *)");
  const select = fixes.func("void XFixesSelectSelectionInput(void *, unsigned long, unsigned long, unsigned long)");
  const display = open(null);
  if (!display) throw new Error("Cannot open the X11 display.");
  if (!query(display, [0], [0])) {
    close(display);
    throw new Error("X11 selection events are unavailable.");
  }
  const selection = atomOf(display, `_NET_WM_CM_S${screenOf(display)}`, 0);
  select(display, rootOf(display), selection, OWNER_EVENTS);
  const owned = () => Number(ownerOf(display, selection)) !== 0;
  const event = Buffer.alloc(24 * koffi.sizeof("long"));
  const listeners = new Set<() => void>();
  let running = owned();
  let closed = false;
  let settle: ReturnType<typeof setTimeout> | undefined;
  const settled = () => {
    settle = undefined;
    running = owned();
    for (const listener of listeners) listener();
  };
  const poll = setInterval(() => {
    if (!pending(display)) return;
    while (pending(display)) next(display, event);
    clearTimeout(settle);
    settle = setTimeout(settled, SETTLE_MS);
  }, POLL_MS);
  return {
    get running() {
      return running;
    },
    get runningNow() {
      return !closed && owned();
    },
    onChange: (listener) => void listeners.add(listener),
    dispose: () => {
      closed = true;
      clearInterval(poll);
      clearTimeout(settle);
      listeners.clear();
      close(display);
    },
  };
}
