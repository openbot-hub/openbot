import { EMAIL_CID_ATTRIBUTE } from "@openbot/brand/email-html";

const LABEL_ATTRIBUTE = "data-openbot-picture-label";
const SMALL_PICTURE_WIDTH = 32;
const EMPTY_PICTURE = "data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7";

export const MISSING_PICTURE_STYLE = [
  "<style>",
  ":root:root img:not([src]){display:none!important}",
  `[${LABEL_ATTRIBUTE}]{margin-inline-end:.5em;font-size:max(1em,13px);line-height:1.4;white-space:normal;overflow-wrap:normal;word-break:normal}`,
  `[${LABEL_ATTRIBUTE}=link]{color:#64748b;font-weight:600;text-decoration:underline}`,
  "@keyframes openbot-picture-label{from{visibility:hidden}}",
  `img[${EMAIL_CID_ATTRIBUTE}]+[${LABEL_ATTRIBUTE}]{animation:openbot-picture-label 1s step-end}`,
  `img[src]+[${LABEL_ATTRIBUTE}]{display:none!important}`,
  "</style>",
].join("");

function isSmall(width: string): boolean {
  return width.endsWith("px") && Number.parseFloat(width) <= SMALL_PICTURE_WIDTH;
}

export function labelMissingPictures(page: Document, view: Window): void {
  const pictures = [...page.querySelectorAll<HTMLImageElement>("img:not([src])")].map((image) => {
    const { display, width } = view.getComputedStyle(image);
    return { image, block: display === "block", small: isSmall(width) };
  });
  for (const { image, block, small } of pictures) {
    const text = image.alt.trim();
    const link = image.closest("a[href]");
    const onlyLinkContent = link?.textContent?.trim() === "";
    if (small && !(text && onlyLinkContent)) {
      image.src = EMPTY_PICTURE;
      continue;
    }
    const inline = image.hasAttribute(EMAIL_CID_ATTRIBUTE);
    if (text) {
      const label = page.createElement("span");
      label.setAttribute(LABEL_ATTRIBUTE, onlyLinkContent ? "link" : "");
      if (block) label.style.display = "block";
      label.textContent = text;
      image.after(label);
    }
    if (!inline) image.remove();
  }
}
