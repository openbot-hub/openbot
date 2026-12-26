import { createRequire } from "node:module";
import type * as Koffi from "koffi";

export const SHAPE_BOUNDING = 0;
export const SHAPE_INPUT = 2;

const requireModule = createRequire(import.meta.url);
let readShapeAfterFirstUse: ((xid: number, kind: number) => unknown[]) | undefined;

export function readShape(xid: number, kind: number): unknown[] {
  readShapeAfterFirstUse ??= (() => {
    const koffi: typeof Koffi = requireModule("koffi");
    const x11 = koffi.load("libX11.so.6");
    const xext = koffi.load("libXext.so.6");
    const rectangle = koffi.struct("E2EXShapeRectangle", {
      x: "short",
      y: "short",
      width: "unsigned short",
      height: "unsigned short",
    });
    const display = x11.func("void *XOpenDisplay(const char *name)")(null);
    if (!display) throw new Error("The harness cannot open the X display to read the window shapes.");
    const free = x11.func("int XFree(void *data)");
    const sync = x11.func("int XSync(void *display, int discard)");
    const rectangles = xext.func(
      "E2EXShapeRectangle *XShapeGetRectangles(void *display, unsigned long window, int kind, _Out_ int *count, _Out_ int *ordering)",
    );
    return (window: number, shapeKind: number) => {
      sync(display, 0);
      const count = [0];
      const first = rectangles(display, window, shapeKind, count, [0]);
      if (!count[0]) return [];
      const shape = koffi.decode(first, rectangle, count[0]);
      free(first);
      return shape;
    };
  })();
  return readShapeAfterFirstUse(xid, kind);
}

let countOpaqueAfterFirstUse: ((xid: number) => number) | undefined;

export function countOpaquePixels(xid: number): number {
  countOpaqueAfterFirstUse ??= (() => {
    const koffi: typeof Koffi = requireModule("koffi");
    const x11 = koffi.load("libX11.so.6");
    const xcomposite = koffi.load("libXcomposite.so.1");
    const image = koffi.struct("E2EXImage", {
      width: "int",
      height: "int",
      xoffset: "int",
      format: "int",
      data: "void *",
      byteOrder: "int",
      bitmapUnit: "int",
      bitmapBitOrder: "int",
      bitmapPad: "int",
      depth: "int",
      bytesPerLine: "int",
      bitsPerPixel: "int",
    });
    const display = x11.func("void *XOpenDisplay(const char *name)")(null);
    if (!display) throw new Error("The harness cannot open the X display to read the window pixels.");
    const sync = x11.func("int XSync(void *display, int discard)");
    const geometry = x11.func(
      "int XGetGeometry(void *display, unsigned long drawable, _Out_ unsigned long *root, _Out_ int *x, _Out_ int *y, _Out_ unsigned int *width, _Out_ unsigned int *height, _Out_ unsigned int *border, _Out_ unsigned int *depth)",
    );
    const getImage = x11.func(
      "void *XGetImage(void *display, unsigned long drawable, int x, int y, unsigned int width, unsigned int height, unsigned long planes, int format)",
    );
    const destroyImage = x11.func("int XDestroyImage(void *image)");
    const freePixmap = x11.func("int XFreePixmap(void *display, unsigned long pixmap)");
    const namePixmap = xcomposite.func("unsigned long XCompositeNameWindowPixmap(void *display, unsigned long window)");
    const redirect = xcomposite.func("void XCompositeRedirectWindow(void *display, unsigned long window, int update)");
    const redirected = new Set<number>();
    return (window: number) => {
      if (!redirected.has(window)) redirect(display, window, 0);
      redirected.add(window);
      sync(display, 0);
      const pixmap = namePixmap(display, window);
      const width = [0];
      const height = [0];
      const depth = [0];
      geometry(display, pixmap, [0], [0], [0], width, height, [0], depth);
      if (depth[0] !== 32) throw new Error(`The dock window has depth ${depth[0]}, not 32.`);
      const pointer = getImage(display, pixmap, 0, 0, width[0], height[0], 0xffffffff, 2);
      if (!pointer) throw new Error("The harness cannot read the window pixels.");
      const { data, bytesPerLine, height: rows } = koffi.decode(pointer, image);
      const bytes: Uint8Array = koffi.decode(data, koffi.array("uint8_t", bytesPerLine * rows, "Typed"));
      let opaque = 0;
      for (let index = 3; index < bytes.length; index += 4) if (bytes[index] === 255) opaque += 1;
      destroyImage(pointer);
      freePixmap(display, pixmap);
      return opaque;
    };
  })();
  return countOpaqueAfterFirstUse(xid);
}
