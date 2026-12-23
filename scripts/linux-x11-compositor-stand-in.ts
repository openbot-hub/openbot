import { createRequire } from "node:module";
import type * as Koffi from "koffi";

const koffi: typeof Koffi = createRequire(import.meta.url)("koffi");
const x = koffi.load("libX11.so.6");
const display = x.func("void *XOpenDisplay(const char *)")(null);
if (!display) throw new Error("Cannot open the X11 display.");
const root = x.func("unsigned long XDefaultRootWindow(void *)")(display);
const window = x.func(
  "unsigned long XCreateSimpleWindow(void *, unsigned long, int, int, unsigned int, unsigned int, unsigned int, unsigned long, unsigned long)",
)(display, root, -1, -1, 1, 1, 0, 0, 0);
const selection = x.func("unsigned long XInternAtom(void *, const char *, int)")(display, "_NET_WM_CM_S0", 0);
x.func("int XSetSelectionOwner(void *, unsigned long, unsigned long, unsigned long)")(display, selection, window, 0);
x.func("int XSync(void *, int)")(display, 0);
setInterval(() => undefined, 60_000);
