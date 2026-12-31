import { EMAIL_CID_ATTRIBUTE } from "@openbot/brand/email-html";

const LABEL_ATTRIBUTE = "data-openbot-picture-label";
const ATTACHED_LABEL_ATTRIBUTE = "data-openbot-attached-label";
const SENDER_DISPLAY_ATTRIBUTE = "data-openbot-sender-display";
const SMALL_PICTURE_WIDTH = 32;
const EMPTY_PICTURE = "data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7";

export const MISSING_PICTURE_STYLE = [
  "<style>",
  `:root:root:not([${SENDER_DISPLAY_ATTRIBUTE}]) img:not([src]){display:none!important}`,
  `[${LABEL_ATTRIBUTE}]{margin-inline-end:.5em;font-size:max(1em,13px);line-height:1.4;white-space:normal;overflow-wrap:normal;word-break:normal}`,
  `[${LABEL_ATTRIBUTE}=link]{color:#64748b;font-weight:600;text-decoration:underline}`,
  "@keyframes openbot-picture-label{from{visibility:hidden}}",
  `[${ATTACHED_LABEL_ATTRIBUTE}]{animation:openbot-picture-label 1s step-end}`,
  `img[src]+[${ATTACHED_LABEL_ATTRIBUTE}]{display:none!important}`,
  "</style>",
].join("");

function pixels(length: string): number {
  return length.endsWith("px") ? Number.parseFloat(length) : Number.POSITIVE_INFINITY;
}

function isSmall(image: HTMLImageElement, style: CSSStyleDeclaration): boolean {
  const attribute = image.getAttribute("width")?.trim() ?? "";
  const width = !style.width.endsWith("px") && /^\d+$/u.test(attribute) ? Number(attribute) : pixels(style.width);
  return Math.min(width, pixels(style.maxWidth)) <= SMALL_PICTURE_WIDTH;
}

export function labelMissingPictures(page: Document, view: Window): void {
  const root = page.documentElement;
  const images = [...page.querySelectorAll<HTMLImageElement>("img:not([src])")];
  const small = new Set(images.filter((image) => isSmall(image, view.getComputedStyle(image))));
  root.setAttribute(SENDER_DISPLAY_ATTRIBUTE, "");
  const shown = images
    .map((image) => ({ image, display: view.getComputedStyle(image).display }))
    .filter(({ display }) => display !== "none");
  root.removeAttribute(SENDER_DISPLAY_ATTRIBUTE);
  for (const { image, display } of shown) {
    const text = image.alt.trim();
    const link = image.closest("a[href]");
    const onlyLinkContent = link?.textContent?.trim() === "";
    if (small.has(image) && !(text && onlyLinkContent)) {
      image.src = EMPTY_PICTURE;
      continue;
    }
    const attached = image.hasAttribute(EMAIL_CID_ATTRIBUTE);
    if (text) {
      const label = page.createElement("span");
      label.setAttribute(LABEL_ATTRIBUTE, onlyLinkContent ? "link" : "");
      if (attached) label.setAttribute(ATTACHED_LABEL_ATTRIBUTE, "");
      if (display === "block") label.style.display = "block";
      label.textContent = text;
      image.after(label);
    }
    if (!attached) image.remove();
  }
}
