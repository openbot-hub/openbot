import type { WebContents } from "electron";

const WIDTH = "data-openbot-list-width";
const HEIGHT = "data-openbot-list-height";
const FIELD = `select[${WIDTH}]`;

const IN_PAGE_LIST_CSS = `
${FIELD} {
  appearance: base-select !important;
  box-sizing: border-box !important;
  width: attr(${WIDTH} px) !important;
  height: attr(${HEIGHT} px) !important;
  min-width: 0 !important;
  min-height: 0 !important;
  max-width: none !important;
  max-height: none !important;
  white-space: nowrap !important;
  overflow: clip !important;
}
${FIELD}::picker-icon { display: none !important; }
${FIELD}::picker(select) {
  appearance: base-select !important;
  pointer-events: auto !important;
  color: CanvasText !important;
  background: Canvas !important;
}
${FIELD} :is(option, optgroup, legend), ${FIELD} option * {
  color: CanvasText !important;
  -webkit-text-fill-color: currentcolor !important;
  background: transparent !important;
}
${FIELD} option:disabled { color: GrayText !important; }
${FIELD} option:enabled:is(:hover, :focus-visible) {
  background: color-mix(in srgb, CanvasText 15%, Canvas) !important;
}`;

const START_SCRIPT = `(() => {
  if (globalThis.openbotStopViewSelects) return;
  const stop = new AbortController();
  const capture = { capture: true, signal: stop.signal };
  const mac = navigator.platform.startsWith("Mac");
  const listKeys = [" ", ...(mac ? ["ArrowDown", "ArrowUp"] : ["Enter", "F4"])];
  let field = null;
  let closing;
  const release = () => {
    field?.removeAttribute("${WIDTH}");
    field?.removeAttribute("${HEIGHT}");
    field = null;
  };
  const releaseClosed = () => {
    clearTimeout(closing);
    closing = setTimeout(() => { if (field && !field.matches(":open")) release(); });
  };
  const prepare = (select) => {
    if (select?.localName !== "select" || select.multiple || select.size > 1 || select.matches(":open, :disabled")) return;
    clearTimeout(closing);
    release();
    const { offsetWidth, offsetHeight } = select;
    select.setAttribute("${WIDTH}", offsetWidth);
    select.setAttribute("${HEIGHT}", offsetHeight);
    field = select;
  };
  const fieldOf = (node) => node instanceof Element ? node.closest("select") : null;
  addEventListener("mousedown", (event) => {
    if (event.isTrusted && event.button === 0) prepare(event.target);
  }, capture);
  addEventListener("mousedown", (event) => {
    if (event.target === field && !event.defaultPrevented) field.focus({ preventScroll: true, focusVisible: false });
  }, { signal: stop.signal });
  addEventListener("keydown", (event) => {
    const opens = listKeys.includes(event.key) || (event.altKey && /^Arrow(?:Down|Up)$/.test(event.key));
    if (event.isTrusted && opens && !event.ctrlKey && !event.metaKey) prepare(event.target);
  }, capture);
  let pressed = null;
  addEventListener("keydown", (event) => { pressed = event; }, capture);
  addEventListener("keypress", (event) => {
    if (mac || event.key !== "Enter" || event.target !== field) return;
    event.preventDefault();
    field.showPicker();
  }, capture);
  addEventListener("keyup", (event) => {
    if (mac || event.key !== "F4" || event.target !== field || pressed?.target !== field) return;
    if (!pressed.defaultPrevented && !field.matches(":open")) field.showPicker();
  }, capture);
  for (const type of ["blur", "focus", "focusin", "focusout"]) {
    addEventListener(type, (event) => {
      const select = fieldOf(event.target);
      if (select && select === fieldOf(event.relatedTarget)) event.stopImmediatePropagation();
      releaseClosed();
    }, capture);
  }
  for (const type of ["mouseup", "keyup"]) addEventListener(type, releaseClosed, capture);
  for (const type of ["keydown", "keypress", "keyup"]) {
    addEventListener(type, (event) => {
      if (fieldOf(event.target) && fieldOf(event.target) !== event.target) event.stopImmediatePropagation();
    }, capture);
  }
  globalThis.openbotStopViewSelects = () => {
    stop.abort();
    release();
    delete globalThis.openbotStopViewSelects;
  };
})()`;

export const CLOSE_IN_PAGE_LIST = `if (this.matches('[${WIDTH}]:open')) this.removeAttribute('${WIDTH}');`;

export function styleViewSelects(contents: WebContents): void {
  void contents.insertCSS(IN_PAGE_LIST_CSS, { cssOrigin: "user" }).catch(() => undefined);
}

export function viewSelectScript(watched: boolean): string {
  return watched ? START_SCRIPT : "globalThis.openbotStopViewSelects?.()";
}
