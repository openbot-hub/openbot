export type ChatPreviewKind = "html" | "mermaid";

const PREVIEW_LANGUAGES = new Map<string, ChatPreviewKind>([
  ["html", "html"],
  ["htm", "html"],
  ["xhtml", "html"],
  ["mermaid", "mermaid"],
  ["mmd", "mermaid"],
]);

export function chatPreviewKind(language: string | undefined): ChatPreviewKind | null {
  const name = language?.trim().split(/\s+/u)[0]?.toLowerCase() ?? "";
  return PREVIEW_LANGUAGES.get(name) ?? null;
}

export const CHAT_HTML_PREVIEW_POLICY = [
  "default-src 'none'",
  "style-src 'unsafe-inline'",
  "img-src data:",
  "font-src data:",
  "media-src data:",
  "form-action 'none'",
  "base-uri 'none'",
].join("; ");

export const CHAT_HTML_PREVIEW_TEXT_PROPERTIES = {
  fontFamily: "--openbot-preview-font-family",
  fontSize: "--openbot-preview-font-size",
  lineHeight: "--openbot-preview-line-height",
} as const;

const SYSTEM_TEXT_STYLE = "body{margin:0;padding:12px;font-family:system-ui,sans-serif}";

const CHAT_TEXT_STYLE = [
  ":where(html){",
  `font-family:var(${CHAT_HTML_PREVIEW_TEXT_PROPERTIES.fontFamily},system-ui,sans-serif);`,
  `font-size:var(${CHAT_HTML_PREVIEW_TEXT_PROPERTIES.fontSize},medium);`,
  `line-height:var(${CHAT_HTML_PREVIEW_TEXT_PROPERTIES.lineHeight},normal)}`,
  "body{margin:0;padding:12px}",
].join("");

export function chatHtmlPreviewDocument(html: string, options: { chatText?: boolean } = {}): string {
  return [
    "<!doctype html>",
    '<html><head><meta charset="utf-8">',
    `<meta http-equiv="Content-Security-Policy" content="${CHAT_HTML_PREVIEW_POLICY}">`,
    '<meta name="viewport" content="width=device-width, initial-scale=1">',
    '<base target="_blank">',
    `<style>html{color-scheme:light;background:Canvas;color:CanvasText}${options.chatText ? CHAT_TEXT_STYLE : SYSTEM_TEXT_STYLE}</style>`,
    "</head><body>",
    html,
    "</body></html>",
  ].join("");
}

const MERMAID_REMOTE_CONTENT_HINT = /img|image|icon|sprite|href|src|url|import|http|\/\/|\\|&#|\uFB02\xB0/iu;
const MERMAID_ADDRESS = /http|\/\/|url\(/iu;
const MERMAID_DIRECTIVE = /^[^\S\n]*%%\{\s*(?:\w+\s*:\s*\{(?:(?!%%)[^\u2028\u2029])*|wrap\s*)\}%%[^\S\n]*$/gmu;
const MERMAID_DROPPED_TEXT = /[\p{Cc};"]|!important/gu;
const MERMAID_COMMENT_LINE = /^[^\S\n]*%%(?!\{)[^\n]+\n?/gmu;
const MERMAID_CHARACTER_CODE = /[&#](?:(\d+)|(amp|num|sol|bsol|colon|tab|newline));/giu;
const MERMAID_NAMED_CHARACTERS: Record<string, string> = {
  amp: "&",
  num: "#",
  sol: "/",
  bsol: "\\",
  colon: ":",
  tab: "\t",
  newline: "\n",
};
const MERMAID_DECODE_PASSES = 4;

export function mermaidMayLoadRemoteContent(source: string): boolean {
  if (MERMAID_REMOTE_CONTENT_HINT.test(source)) return true;
  const lines = source.replace(/\r\n?/gu, "\n");
  const body = lines.replace(MERMAID_DIRECTIVE, "");
  if (body.includes("%%{")) return true;
  return decodedMermaidMayLoad(lines) || decodedMermaidMayLoad(body.replace(MERMAID_COMMENT_LINE, ""));
}

function decodedMermaidMayLoad(source: string): boolean {
  let text = source;
  for (let pass = 0; pass < MERMAID_DECODE_PASSES; pass += 1) {
    if (MERMAID_REMOTE_CONTENT_HINT.test(text) || MERMAID_ADDRESS.test(text.replace(MERMAID_DROPPED_TEXT, "")))
      return true;
    const decoded = decodeMermaidCharacters(text);
    if (decoded === text) return false;
    text = decoded;
  }
  return true;
}

function decodeMermaidCharacters(source: string): string {
  return source.replace(MERMAID_CHARACTER_CODE, (code, number?: string, name?: string) => {
    if (name) return MERMAID_NAMED_CHARACTERS[name.toLowerCase()] ?? code;
    const point = Number(number);
    return point > 0 && point < 128 ? String.fromCharCode(point) : code;
  });
}

export const CHAT_MERMAID_FONT_FAMILY =
  '-apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Helvetica, Arial, sans-serif';

export function sizedMermaidSvg(svg: string): string {
  const viewBox = /<svg\b[^>]*\bviewBox="([^"]+)"/u.exec(svg)?.[1];
  const [, , width, height] =
    viewBox
      ?.trim()
      .split(/[\s,]+/u)
      .map(Number) ?? [];
  if (!width || !height || !Number.isFinite(width) || !Number.isFinite(height)) return svg;
  return svg.replace(/<svg\b[^>]*>/u, (tag) =>
    tag
      .replace(/\s(?:width|height)="[^"]*"/gu, "")
      .replace(/\sstyle="[^"]*"/u, "")
      .replace(/^<svg/u, `<svg width="${Math.ceil(width)}" height="${Math.ceil(height)}"`),
  );
}

export function mermaidImageUrl(svg: string): string {
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(sizedMermaidSvg(svg))}`;
}
