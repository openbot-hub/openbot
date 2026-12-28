import { createOpenBotLogger, toLogValue } from "@openbot/logging";
import type { BrowserWindow, NativeImage, Rectangle } from "electron";
import { type ObjcRuntime, objcRuntime } from "./mac-panel-activation";

const logger = createOpenBotLogger("mac-panel-picture");
const PAGE_VIEW_CLASS = "ViewsCompositorSuperview";
const VIEW_MIN_X_MARGIN = 1;
const VIEW_MAX_X_MARGIN = 1 << 2;
const VIEW_MIN_Y_MARGIN = 1 << 3;
const VIEW_MAX_Y_MARGIN = 1 << 5;
const WINDOW_ABOVE = 1;
let missingPageReported = false;

function commitTogether(objc: ObjcRuntime, change: () => void): void {
  const transaction = objc.getClass("CATransaction");
  objc.sendVoid(transaction, objc.sel("begin"));
  try {
    objc.sendBool(transaction, objc.sel("setDisableActions:"), true);
    change();
  } finally {
    objc.sendVoid(transaction, objc.sel("commit"));
  }
}

export interface PanelPicture {
  hidePage: () => void;
  showPage: () => void;
  remove: () => void;
}

export function showPanelPicture(
  window: BrowserWindow,
  picture: NativeImage,
  area: Rectangle,
  edge: "left" | "right",
): PanelPicture | null {
  if (process.platform !== "darwin" || picture.isEmpty()) return null;
  try {
    const objc = objcRuntime();
    const root = objc.pointerOf(window.getNativeWindowHandle());
    const views = objc.sendPointer(root, objc.sel("subviews"));
    const page = Array.from({ length: Number(objc.sendUnsigned(views, objc.sel("count"))) }, (_, index) =>
      objc.sendPointerAt(views, objc.sel("objectAtIndex:"), index),
    ).find((view) => objc.classNameOf(view) === PAGE_VIEW_CLASS);
    if (!page) {
      if (!missingPageReported) logger.warn("The panel window has no page view.");
      missingPageReported = true;
      return null;
    }
    const png = picture.toPNG();
    const data = objc.sendBytes(
      objc.sendPointer(objc.getClass("NSData"), objc.sel("alloc")),
      objc.sel("initWithBytes:length:"),
      png,
      png.length,
    );
    const image = objc.sendWithPointer(
      objc.sendPointer(objc.getClass("NSImage"), objc.sel("alloc")),
      objc.sel("initWithData:"),
      data,
    );
    objc.sendVoid(data, objc.sel("release"));
    if (!image) return null;
    const [, windowHeight = 0] = window.getContentSize();
    const view = objc.sendRect(
      objc.sendPointer(objc.getClass("NSView"), objc.sel("alloc")),
      objc.sel("initWithFrame:"),
      { ...area, y: windowHeight - area.y - area.height },
    );
    objc.sendBool(view, objc.sel("setWantsLayer:"), true);
    objc.sendSetPointer(objc.sendPointer(view, objc.sel("layer")), objc.sel("setContents:"), image);
    objc.sendVoid(image, objc.sel("release"));
    const inward = edge === "left" ? VIEW_MAX_X_MARGIN : VIEW_MIN_X_MARGIN;
    objc.sendSetUnsigned(view, objc.sel("setAutoresizingMask:"), inward | VIEW_MIN_Y_MARGIN | VIEW_MAX_Y_MARGIN);
    const layer = objc.sendPointer(page, objc.sel("layer"));
    const setPageOpacity = (opacity: number) => {
      if (window.isDestroyed()) return;
      commitTogether(objc, () => objc.sendFloat(layer, objc.sel("setOpacity:"), opacity));
    };
    commitTogether(objc, () =>
      objc.sendPlaced(root, objc.sel("addSubview:positioned:relativeTo:"), view, WINDOW_ABOVE, page),
    );
    let removed = false;
    return {
      hidePage: () => setPageOpacity(0),
      showPage: () => setPageOpacity(1),
      remove: () => {
        if (removed) return;
        removed = true;
        if (!window.isDestroyed()) commitTogether(objc, () => objc.sendVoid(view, objc.sel("removeFromSuperview")));
        objc.sendVoid(view, objc.sel("release"));
      },
    };
  } catch (error) {
    logger.warn("Unable to show the panel picture:", toLogValue(error));
    return null;
  }
}
