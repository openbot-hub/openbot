import { EMAIL_CID_ATTRIBUTE } from "@openbot/brand/email-html";

const FALLBACK_ATTR = "data-openbot-image-fallback";
const INLINE_FALLBACK_ATTR = "data-openbot-inline-fallback";
const PROBE_ATTR = "data-openbot-probe-images";
const ICON_MAX_PX = 32;
const TRANSPARENT_PIXEL = "data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7";

export const BLOCKED_IMAGE_STYLE = [
  "<style>",
  `:root:root:not([${PROBE_ATTR}]) img:not([src]){display:none!important}`,
  `[${FALLBACK_ATTR}]{margin-inline-end:.5em;font-size:max(1em,13px);line-height:1.4;white-space:normal;overflow-wrap:normal;word-break:normal}`,
  `[${FALLBACK_ATTR}=link]{color:#64748b;font-weight:600;text-decoration:underline}`,
  "@keyframes openbot-inline-fallback{from{visibility:hidden}}",
  `[${INLINE_FALLBACK_ATTR}]{animation:openbot-inline-fallback 1s step-end}`,
  `img[src]+[${INLINE_FALLBACK_ATTR}]{display:none!important}`,
  "</style>",
].join("");

function parsePx(value: string): number | null {
  if (!value.endsWith("px")) return null;
  const parsed = Number.parseFloat(value);
  return Number.isFinite(parsed) ? parsed : null;
}

function parsePercent(value: string): number | null {
  if (!value.endsWith("%")) return null;
  const parsed = Number.parseFloat(value);
  return Number.isFinite(parsed) ? parsed : null;
}

function parseDimensionAttribute(value: string | null): number | null {
  const trimmed = value?.trim() ?? "";
  if (!/^\d+(?:\.\d+)?(?:px)?$/iu.test(trimmed)) return null;
  return Number.parseFloat(trimmed);
}

function containingBlockWidth(image: HTMLImageElement, view: Window): number {
  let node = image.parentElement;
  while (node && view.getComputedStyle(node).display === "inline") {
    node = node.parentElement;
  }
  return node?.getBoundingClientRect().width ?? 0;
}

function isSmallImage(image: HTMLImageElement, view: Window): boolean {
  const style = view.getComputedStyle(image);
  const cssWidth = parsePx(style.width);
  const cssMaxWidth = parsePx(style.maxWidth);
  const attrWidth = parseDimensionAttribute(image.getAttribute("width"));
  const pct = parsePercent(style.width);
  let width: number | null;
  if (cssWidth !== null) {
    width = cssWidth;
  } else if (pct !== null) {
    const containerWidth = containingBlockWidth(image, view);
    width = containerWidth > 0 ? containerWidth * (pct / 100) : attrWidth;
  } else {
    width = attrWidth;
  }
  const effective = width !== null && cssMaxWidth !== null ? Math.min(width, cssMaxWidth) : (width ?? cssMaxWidth);
  return effective !== null && effective <= ICON_MAX_PX;
}

export function prepareBlockedImages(page: Document, view: Window): void {
  const images = [...page.querySelectorAll<HTMLImageElement>("img:not([src])")];
  if (images.length === 0) return;

  const candidates = images.map((element) => ({
    element,
    small: isSmallImage(element, view),
  }));

  const root = page.documentElement;
  root.setAttribute(PROBE_ATTR, "");
  const visible = candidates
    .map((item) => ({
      ...item,
      display: view.getComputedStyle(item.element).display,
      alt: item.element.alt.trim(),
      link: item.element.closest("a[href]"),
    }))
    .filter((item) => item.display !== "none");
  root.removeAttribute(PROBE_ATTR);

  const emptyLinks = new Set<Element>();
  const linksWithPrimaryAlt = new Set<Element>();
  for (const item of visible) {
    if (!item.link) continue;
    if (item.link.textContent?.trim() === "") emptyLinks.add(item.link);
    if (!item.small && item.alt) linksWithPrimaryAlt.add(item.link);
  }

  for (const { element, small, display, alt, link } of visible) {
    const imageOnlyLink = link !== null && emptyLinks.has(link);
    const needsLinkLabel = Boolean(alt) && imageOnlyLink && !linksWithPrimaryAlt.has(link);
    if (small && !needsLinkLabel) {
      element.src = TRANSPARENT_PIXEL;
      continue;
    }
    const inline = element.hasAttribute(EMAIL_CID_ATTRIBUTE);
    if (alt) {
      const span = page.createElement("span");
      span.setAttribute(FALLBACK_ATTR, imageOnlyLink ? "link" : "");
      if (inline) span.setAttribute(INLINE_FALLBACK_ATTR, "");
      if (display === "block") span.style.display = "block";
      span.textContent = alt;
      element.after(span);
    }
    if (!inline) element.remove();
  }
}
