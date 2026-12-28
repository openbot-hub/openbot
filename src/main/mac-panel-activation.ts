import { createRequire } from "node:module";
import { createOpenBotLogger, toLogValue } from "@openbot/logging";
import type { BaseWindow, BrowserWindow, Rectangle } from "electron";
import type * as Koffi from "koffi";

const logger = createOpenBotLogger("mac-panel-activation");
const requireModule = createRequire(import.meta.url);

export interface ObjcRuntime {
  pointerOf: (handle: Buffer) => unknown;
  sel: (name: string) => unknown;
  getClass: (name: string) => unknown;
  sendPointer: (receiver: unknown, selector: unknown) => unknown;
  sendRespondsTo: (receiver: unknown, selector: unknown, query: unknown) => boolean;
  sendBool: (receiver: unknown, selector: unknown, value: boolean) => void;
  sendCString: (receiver: unknown, selector: unknown, value: string) => unknown;
  sendSetPointer: (receiver: unknown, selector: unknown, value: unknown) => void;
  sendUnsigned: (receiver: unknown, selector: unknown) => number | bigint;
  sendSetUnsigned: (receiver: unknown, selector: unknown, value: number) => void;
  classNameOf: (receiver: unknown) => string;
  sendVoid: (receiver: unknown, selector: unknown) => void;
  sendFloat: (receiver: unknown, selector: unknown, value: number) => void;
  sendWithPointer: (receiver: unknown, selector: unknown, value: unknown) => unknown;
  sendPointerAt: (receiver: unknown, selector: unknown, index: number) => unknown;
  sendBytes: (receiver: unknown, selector: unknown, bytes: Buffer, length: number) => unknown;
  sendRect: (receiver: unknown, selector: unknown, rect: Rectangle) => unknown;
  sendPlaced: (receiver: unknown, selector: unknown, view: unknown, order: number, sibling: unknown) => void;
}

const COLLECTION_BEHAVIOR_MANAGED = 1 << 2;
const COLLECTION_BEHAVIOR_TRANSIENT = 1 << 3;
const COLLECTION_BEHAVIOR_STATIONARY = 1 << 4;
const ANIMATION_BEHAVIOR_NONE = 2;

let runtime: ObjcRuntime | null = null;

export function objcRuntime(): ObjcRuntime {
  if (runtime) return runtime;
  const koffi: typeof Koffi = requireModule("koffi");
  const objc = koffi.load("/usr/lib/libobjc.A.dylib");
  const rect = koffi.struct({ x: "double", y: "double", width: "double", height: "double" });
  runtime = {
    pointerOf: (handle) => koffi.decode(handle, "void *"),
    sel: objc.func("void *sel_registerName(const char *name)"),
    getClass: objc.func("void *objc_getClass(const char *name)"),
    sendPointer: objc.func("objc_msgSend", "void *", ["void *", "void *"]),
    sendRespondsTo: objc.func("objc_msgSend", "bool", ["void *", "void *", "void *"]),
    sendBool: objc.func("objc_msgSend", "void", ["void *", "void *", "bool"]),
    sendCString: objc.func("objc_msgSend", "void *", ["void *", "void *", "const char *"]),
    sendSetPointer: objc.func("objc_msgSend", "void", ["void *", "void *", "void *"]),
    sendUnsigned: objc.func("objc_msgSend", "uint64", ["void *", "void *"]),
    sendSetUnsigned: objc.func("objc_msgSend", "void", ["void *", "void *", "uint64"]),
    classNameOf: objc.func("const char *object_getClassName(void *object)"),
    sendVoid: objc.func("objc_msgSend", "void", ["void *", "void *"]),
    sendFloat: objc.func("objc_msgSend", "void", ["void *", "void *", "float"]),
    sendWithPointer: objc.func("objc_msgSend", "void *", ["void *", "void *", "void *"]),
    sendPointerAt: objc.func("objc_msgSend", "void *", ["void *", "void *", "uint64"]),
    sendBytes: objc.func("objc_msgSend", "void *", ["void *", "void *", "const void *", "uint64"]),
    sendRect: objc.func("objc_msgSend", "void *", ["void *", "void *", rect]),
    sendPlaced: objc.func("objc_msgSend", "void", ["void *", "void *", "void *", "int64", "void *"]),
  };
  return runtime;
}

function withPanelSetter(
  window: BaseWindow,
  setterName: string,
  failureMessage: string,
  apply: (objc: ObjcRuntime, nsWindow: unknown, setter: unknown) => void,
): void {
  if (process.platform !== "darwin") return;
  try {
    const objc = objcRuntime();
    const nsWindow = objc.sendPointer(objc.pointerOf(window.getNativeWindowHandle()), objc.sel("window"));
    const setter = objc.sel(setterName);
    if (!nsWindow || !objc.sendRespondsTo(nsWindow, objc.sel("respondsToSelector:"), setter)) {
      logger.warn(`The panel window has no ${setterName} method.`);
      return;
    }
    apply(objc, nsWindow, setter);
  } catch (error) {
    logger.warn(failureMessage, toLogValue(error));
  }
}

export function preventPanelActivation(window: BrowserWindow): void {
  withPanelSetter(
    window,
    "_setPreventsActivation:",
    "Unable to stop the panel from activating OpenBot:",
    (objc, nsWindow, setter) => objc.sendBool(nsWindow, setter, true),
  );
}

export function hidePanelFromWindowSwitchers(window: BaseWindow): void {
  withPanelSetter(
    window,
    "setAccessibilitySubrole:",
    "Unable to hide the panel from window switchers:",
    (objc, nsWindow, setter) => {
      const subrole = objc.sendCString(
        objc.getClass("NSString"),
        objc.sel("stringWithUTF8String:"),
        "AXFloatingWindow",
      );
      if (!subrole) {
        logger.warn("Unable to make the floating window subrole.");
        return;
      }
      objc.sendSetPointer(nsWindow, setter, subrole);
    },
  );
}

export function keepPanelThroughAppHide(window: BrowserWindow): void {
  withPanelSetter(
    window,
    "setCanHide:",
    "Unable to keep the panel on screen when OpenBot hides:",
    (objc, nsWindow, setter) => objc.sendBool(nsWindow, setter, false),
  );
}

export function keepPanelStationary(window: BrowserWindow): void {
  withPanelSetter(
    window,
    "setCollectionBehavior:",
    "Unable to keep the panel off the Space switch:",
    (objc, nsWindow, setter) => {
      const behavior = Number(objc.sendUnsigned(nsWindow, objc.sel("collectionBehavior")));
      const stationary =
        (behavior & ~(COLLECTION_BEHAVIOR_MANAGED | COLLECTION_BEHAVIOR_TRANSIENT)) | COLLECTION_BEHAVIOR_STATIONARY;
      objc.sendSetUnsigned(nsWindow, setter, stationary);
    },
  );
}

export function showPanelWithoutAnimation(window: BrowserWindow): void {
  withPanelSetter(
    window,
    "setAnimationBehavior:",
    "Unable to turn off the panel animation:",
    (objc, nsWindow, setter) => objc.sendSetUnsigned(nsWindow, setter, ANIMATION_BEHAVIOR_NONE),
  );
}
