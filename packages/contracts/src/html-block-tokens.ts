import type { Token, Tokens } from "marked";
import { decodeHtmlEntities } from "./html-entities";

interface HtmlElement {
  tag: string;
  href?: string | undefined;
  children: HtmlNode[];
}

type HtmlNode = HtmlElement | string;

const HEADING_TAGS = new Set(["h1", "h2", "h3", "h4", "h5", "h6"]);
const BLOCK_TAGS = new Set([...HEADING_TAGS, "p", "div", "ul", "ol", "li", "blockquote", "pre", "hr"]);
const INLINE_TAGS = new Set(["span", "br", "b", "strong", "i", "em", "s", "del", "code", "a"]);
const BLOCK_CONTAINERS = new Set(["", "div", "li", "blockquote"]);
const LIST_TAGS = new Set(["ul", "ol"]);
const LINKLESS_TAGS = new Set(["a", "code", "pre"]);
const VOID_TAGS = new Set(["br", "hr"]);
const SHARED_ATTRIBUTES = new Set(["style", "dir"]);
const TAG = /^<(\/?)([a-z][a-z0-9]*)((?:\s+[a-z][a-z0-9-]*(?:\s*=\s*(?:"[^"]*"|'[^']*'|[^\s"'=<>`]+))?)*)\s*(\/?)>/iu;
const ATTRIBUTE = /([a-z][a-z0-9-]*)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'=<>`]+)))?/giu;
const WEB_HREF = /^https?:\/\/[^\s<>"\\]+$/iu;
const HTML_SPACE = /[ \t\n\r\f]+/gu;
const BARE_URL = /https?:\/\/[^\s<>"\\]+/giu;
const URL_END_PUNCTUATION = new Set(".,!?;:'*_~");
const MAX_DEPTH = 32;

function elementFrom(tag: string, attributes: string): HtmlElement | undefined {
  const element: HtmlElement = { tag, children: [] };
  for (const [, name = "", doubleQuoted, singleQuoted, bare] of attributes.matchAll(ATTRIBUTE)) {
    const key = name.toLowerCase();
    if (tag === "a" && key === "href") {
      const href = decodeHtmlEntities(doubleQuoted ?? singleQuoted ?? bare ?? "").trim();
      if (!WEB_HREF.test(href)) return undefined;
      element.href = href;
    } else if (!SHARED_ATTRIBUTES.has(key)) return undefined;
  }
  return element;
}

function acceptsChild(parent: HtmlElement, tag: string): boolean {
  if (LIST_TAGS.has(parent.tag)) return tag === "li";
  if (tag === "li") return false;
  return INLINE_TAGS.has(tag) || BLOCK_CONTAINERS.has(parent.tag);
}

function parseHtml(source: string): HtmlElement | undefined {
  const root: HtmlElement = { tag: "", children: [] };
  const open: HtmlElement[] = [root];
  let rest = source;
  while (rest.length > 0) {
    const parent = open.at(-1) ?? root;
    const tagStart = rest.indexOf("<");
    if (tagStart !== 0) {
      const text = tagStart < 0 ? rest : rest.slice(0, tagStart);
      if (LIST_TAGS.has(parent.tag) && text.trim()) return undefined;
      parent.children.push(text);
      rest = rest.slice(text.length);
      continue;
    }
    const match = TAG.exec(rest);
    if (!match) return undefined;
    const [whole, closing, name = "", attributes = "", selfClosing] = match;
    const tag = name.toLowerCase();
    if (!BLOCK_TAGS.has(tag) && !INLINE_TAGS.has(tag)) return undefined;
    rest = rest.slice(whole.length);
    if (closing) {
      if (attributes.trim() || selfClosing || VOID_TAGS.has(tag) || parent.tag !== tag) return undefined;
      open.pop();
      continue;
    }
    const element = elementFrom(tag, attributes);
    if (!element || !acceptsChild(parent, tag)) return undefined;
    if (tag === "a" && open.some((ancestor) => LINKLESS_TAGS.has(ancestor.tag))) return undefined;
    parent.children.push(element);
    if (!selfClosing && !VOID_TAGS.has(tag)) open.push(element);
    if (open.length > MAX_DEPTH) return undefined;
  }
  return open.length === 1 ? root : undefined;
}

function textContent(node: HtmlNode): string {
  if (typeof node === "string") return decodeHtmlEntities(node);
  if (node.tag === "br") return "\n";
  return node.children.map(textContent).join("");
}

function sourceOf(tokens: readonly Token[]): string {
  return tokens.map((token) => token.raw).join("");
}

function literal(text: string): Tokens.Escape {
  return { type: "escape", raw: text, text };
}

function linkToken(href: string, tokens: Token[]): Tokens.Link {
  const text = sourceOf(tokens);
  return { type: "link", raw: text, href, title: null, text, tokens };
}

function bareUrl(match: string): string {
  let end = match.length;
  let unmatchedParentheses = match.split(")").length - match.split("(").length;
  for (; end > 0; end -= 1) {
    const last = match.charAt(end - 1);
    if (last === ")" && unmatchedParentheses > 0) unmatchedParentheses -= 1;
    else if (!URL_END_PUNCTUATION.has(last)) break;
  }
  return match.slice(0, end);
}

function textTokens(text: string, inLink: boolean): Token[] {
  if (inLink) return [literal(text)];
  const tokens: Token[] = [];
  let cursor = 0;
  for (const match of text.matchAll(BARE_URL)) {
    const url = bareUrl(match[0]);
    if (!WEB_HREF.test(url)) continue;
    if (match.index > cursor) tokens.push(literal(text.slice(cursor, match.index)));
    tokens.push(linkToken(url, [literal(url)]));
    cursor = match.index + url.length;
  }
  if (cursor < text.length) tokens.push(literal(text.slice(cursor)));
  return tokens;
}

function inlineTokens(nodes: readonly HtmlNode[], line: { open: boolean }, inLink = false): Token[] {
  return nodes.flatMap((node): Token[] => {
    if (typeof node === "string") {
      const collapsed = decodeHtmlEntities(node.replace(HTML_SPACE, " "));
      const text = line.open ? collapsed : collapsed.replace(/^ /u, "");
      if (!text) return [];
      line.open = !text.endsWith(" ");
      return textTokens(text, inLink);
    }
    if (node.tag === "br") {
      line.open = false;
      return [{ type: "br", raw: "\n" }];
    }
    if (node.tag === "code") {
      const text = textContent(node).replace(HTML_SPACE, " ");
      if (!text.trim()) return [];
      line.open = true;
      return [{ type: "codespan", raw: text, text }];
    }
    const tokens = inlineTokens(node.children, line, inLink || node.href !== undefined);
    const raw = sourceOf(tokens);
    switch (node.tag) {
      case "b":
      case "strong":
        return raw.trim() ? [{ type: "strong", raw, text: raw, tokens }] : tokens;
      case "i":
      case "em":
        return raw.trim() ? [{ type: "em", raw, text: raw, tokens }] : tokens;
      case "s":
      case "del":
        return raw.trim() ? [{ type: "del", raw, text: raw, tokens }] : tokens;
      case "a":
        if (node.href === undefined) return tokens;
        if (raw.trim()) return [linkToken(node.href, tokens)];
        line.open = true;
        return [linkToken(node.href, [literal(node.href)])];
      default:
        return tokens;
    }
  });
}

function lineTokens(nodes: readonly HtmlNode[]): Token[] {
  const tokens = inlineTokens(nodes, { open: false });
  const start = tokens.findIndex((token) => token.raw.trim());
  const end = tokens.findLastIndex((token) => token.raw.trim());
  return start < 0 ? [] : tokens.slice(start, end + 1);
}

function listItem(item: HtmlElement): Tokens.ListItem {
  const tokens = blockTokens(item.children, "text");
  const raw = tokens.map((token) => token.raw).join("\n");
  return { type: "list_item", raw, text: raw, task: false, loose: false, tokens };
}

function elementTokens(element: HtmlElement): Token[] {
  switch (element.tag) {
    case "hr":
      return [{ type: "hr", raw: "---" }];
    case "pre": {
      const text = textContent(element).replace(/^\n/u, "").trimEnd();
      return text.trim() ? [{ type: "code", raw: text, text }] : [];
    }
    case "blockquote": {
      const tokens = blockTokens(element.children);
      const raw = tokens.map((token) => token.raw).join("\n");
      return tokens.length > 0 ? [{ type: "blockquote", raw, text: raw, tokens }] : [];
    }
    case "ul":
    case "ol": {
      const items = element.children.filter((child) => typeof child !== "string").map(listItem);
      const ordered = element.tag === "ol";
      const raw = items.map((item) => item.raw).join("\n");
      return items.length > 0 ? [{ type: "list", raw, ordered, start: ordered ? 1 : "", loose: false, items }] : [];
    }
  }
  if (!HEADING_TAGS.has(element.tag)) return blockTokens(element.children);
  const tokens = lineTokens(element.children);
  const raw = sourceOf(tokens);
  return raw ? [{ type: "heading", raw, depth: Number(element.tag.slice(1)), text: raw, tokens }] : [];
}

function blockTokens(nodes: readonly HtmlNode[], runType: "paragraph" | "text" = "paragraph"): Token[] {
  const blocks: Token[] = [];
  let run: HtmlNode[] = [];
  const flush = () => {
    const tokens = lineTokens(run);
    const raw = sourceOf(tokens);
    if (raw) blocks.push({ type: runType, raw, text: raw, tokens });
    run = [];
  };
  for (const node of nodes) {
    if (typeof node === "string" || INLINE_TAGS.has(node.tag)) {
      run.push(node);
      continue;
    }
    flush();
    blocks.push(...elementTokens(node));
  }
  flush();
  return blocks;
}

export function formattedHtmlBlocks(tokens: Token[]): Token[] {
  const formatted: Token[] = [];
  for (const token of tokens) {
    if (token.type !== "html") {
      formatted.push(token);
      continue;
    }
    const root = parseHtml(token.raw.trim());
    if (!root) return tokens;
    formatted.push(...blockTokens(root.children));
  }
  return formatted;
}
