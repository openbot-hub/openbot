import {
  type Lexer,
  type Marked,
  type MarkedExtension,
  type Token,
  type Tokens,
  type TokensList,
  walkTokens,
} from "marked";

export interface InlineWrapperToken extends Tokens.Generic {
  type: "inlineWrapper";
  text: string;
  tokens: Token[];
}

const WRAPPER_NAMES = ["div", "p", "span"];
const WRAPPER_ATTRIBUTES = /^(?:\s+(?:dir|style|align)\s*=\s*(?:"[^"<>]*"|'[^'<>]*'|[^\s"'=<>`]+))*\s*$/iu;
const VOID_ELEMENTS = new Set("area base br col embed hr img input link meta source track wbr".split(" "));
const HTML_ELEMENTS = new Set([
  ...WRAPPER_NAMES,
  ...VOID_ELEMENTS,
  ..."a abbr address article aside audio b blockquote body button canvas caption center code dd del details dl dt em".split(
    " ",
  ),
  ..."fieldset figcaption figure font footer form h1 h2 h3 h4 h5 h6 head header html i iframe ins kbd label li main".split(
    " ",
  ),
  ..."mark nav ol option picture pre q s script section select small strike strong style sub summary sup svg".split(
    " ",
  ),
  ..."table tbody td template textarea tfoot th thead title tr u ul video".split(" "),
]);

const TAG = /<(\/?)([a-z][a-z0-9-]*)((?:[^<>"']|"[^"]*"|'[^']*')*)>/iuy;
const PARTIAL_TAG = /<(\/?)([a-z]*)((?:\s+(?:[a-z]*|(?:dir|style|align)\b[^<>]*))?)$/iuy;
const FENCE_START = /(?:[ \t>]|[-*+][ \t]|\d{1,9}[.)][ \t])*(`{3,}(?=[^`\n]*(?:\n|$))|~{3,})/uy;
const WRAPPER_TAG = /<\/?(?:div|p|span)((?:[^<>"']|"[^"]*"|'[^']*')*)>/giu;
const WRAPPER_START = /<(?:div|p|span)\s/iu;
const ONLY_WRAPPER_TAGS = /^(?:[ \t]*<\/?(?:div|p|span)(?:[^<>"'\n]|"[^"\n]*"|'[^'\n]*')*>)*[ \t]*(?:\n|$)/iu;

interface HtmlTag {
  start: number;
  end: number;
  name: string;
  closing: boolean;
  wrapper: boolean;
  attributed: boolean;
  partial: boolean;
}

interface OpenElement {
  tag: HtmlTag;
  parent: OpenElement | undefined;
  kind: "block" | "inline" | "other";
  sample: boolean;
  leading: boolean;
  closed: boolean;
  close: HtmlTag | undefined;
}

interface TextRange {
  start: number;
  end: number;
}

function fenceEnd(body: string, lineStart: number): number | undefined {
  FENCE_START.lastIndex = lineStart;
  const fence = FENCE_START.exec(body)?.[1];
  if (!fence) return undefined;
  let line = body.indexOf("\n", lineStart);
  while (line !== -1) {
    const next = body.indexOf("\n", line + 1);
    const text = body.slice(line + 1, next === -1 ? body.length : next).replace(/^[ \t>]+/u, "");
    if (text.startsWith(fence) && text.trimEnd().replaceAll(fence.charAt(0), "") === "") break;
    line = next;
  }
  const end = line === -1 ? -1 : body.indexOf("\n", line + 1);
  return end === -1 ? body.length : end;
}

function codeSpanEnd(body: string, start: number): number {
  const run = /^`+/u.exec(body.slice(start, start + 64))?.[0].length ?? 1;
  const blank = body.indexOf("\n\n", start);
  const limit = blank === -1 ? body.length : blank;
  let index = start + run;
  while (index < limit) {
    const open = body.indexOf("`", index);
    if (open === -1 || open >= limit) break;
    let close = open;
    while (body[close] === "`") close += 1;
    if (close - open === run) return close;
    index = close;
  }
  return start + run;
}

function htmlTagAt(body: string, start: number, streaming: boolean): HtmlTag | undefined {
  TAG.lastIndex = start;
  const match = TAG.exec(body);
  if (match) {
    const name = (match[2] ?? "").toLowerCase();
    const attributes = match[3] ?? "";
    if (!HTML_ELEMENTS.has(name)) return undefined;
    return {
      start,
      end: start + match[0].length,
      name,
      closing: match[1] === "/",
      wrapper: WRAPPER_NAMES.includes(name) && WRAPPER_ATTRIBUTES.test(attributes),
      attributed: attributes.trim() !== "",
      partial: false,
    };
  }
  if (!streaming) return undefined;
  PARTIAL_TAG.lastIndex = start;
  const partial = PARTIAL_TAG.exec(body);
  if (!partial) return undefined;
  const name = (partial[2] ?? "").toLowerCase();
  const attributed = Boolean(partial[3]);
  if (!WRAPPER_NAMES.some((wrapper) => (attributed ? wrapper === name : wrapper.startsWith(name)))) return undefined;
  return { start, end: body.length, name, closing: partial[1] === "/", wrapper: true, attributed, partial: true };
}

function* htmlTags(body: string, streaming: boolean): Generator<HtmlTag> {
  let index = 0;
  let lineStart = true;
  while (index < body.length) {
    const fence = lineStart ? fenceEnd(body, index) : undefined;
    lineStart = false;
    if (fence !== undefined) {
      index = fence;
      continue;
    }
    const character = body[index];
    if (character === "\n") lineStart = true;
    if (character === "\\" && body[index + 1] !== "\n") {
      index += 2;
    } else if (character === "`") {
      index = codeSpanEnd(body, index);
    } else {
      const tag = character === "<" ? htmlTagAt(body, index, streaming) : undefined;
      if (tag) yield tag;
      if (tag?.wrapper && !tag.closing) lineStart = true;
      index = tag?.end ?? index + 1;
    }
  }
}

function markSample(element: OpenElement | undefined) {
  for (let open = element; open; open = open.parent) open.sample = true;
}

function holdsSample(element: OpenElement, streaming: boolean): boolean {
  if (element.kind === "other") return element.closed || (streaming && element.leading);
  return element.sample && (element.closed || element.kind === "block");
}

function hidden(element: OpenElement, streaming: boolean): boolean {
  for (let open: OpenElement | undefined = element; open; open = open.parent) {
    if (holdsSample(open, streaming)) return false;
    if (open.kind === "block" && !open.close && !streaming) return false;
  }
  return element.kind === "block";
}

function inHtmlSample(element: OpenElement, streaming: boolean): boolean {
  for (let open: OpenElement | undefined = element; open; open = open.parent)
    if (holdsSample(open, streaming)) return true;
  return false;
}

function wrapperTags(
  body: string,
  tags: readonly HtmlTag[],
  streaming: boolean,
): { ranges: TextRange[]; sampleLines: string[] } {
  const elements: OpenElement[] = [];
  const partials: TextRange[] = [];
  let open: OpenElement | undefined;
  let blockTagEnd = -1;
  for (const tag of tags) {
    const afterBlockTag = blockTagEnd !== -1 && body.slice(blockTagEnd, tag.start).trim() === "";
    const lineStart = tag.start === 0 || body[tag.start - 1] === "\n";
    if (tag.closing) {
      const ownLine = body.slice(body.lastIndexOf("\n", tag.start - 1) + 1, tag.start).trim() === "";
      const closes = (skipInline: boolean) => {
        for (let element = open; element; element = element.parent)
          if (
            (tag.partial ? element.tag.name.startsWith(tag.name) : element.tag.name === tag.name) &&
            !(skipInline && element.kind === "inline")
          )
            return element;
      };
      const element = (ownLine ? closes(true) : undefined) ?? closes(false);
      if (!element) continue;
      if (tag.partial) {
        if (element.kind === "block" && hidden(element, streaming)) partials.push(tag);
        continue;
      }
      open = element.parent;
      element.closed = true;
      if (element.kind !== "block" || !ONLY_WRAPPER_TAGS.test(body.slice(tag.end))) continue;
      element.close = tag;
      blockTagEnd = tag.end;
      continue;
    }
    const leading = lineStart || afterBlockTag;
    if (tag.partial) {
      partials.push(tag);
      continue;
    }
    if (tag.name === "br") continue;
    if (!tag.wrapper) {
      markSample(open);
      if (VOID_ELEMENTS.has(tag.name)) continue;
    }
    const alone = tag.attributed || open?.kind === "block" || /^[ \t]*(?:\n|$)/u.test(body.slice(tag.end));
    const kind = !tag.wrapper ? "other" : leading && alone ? "block" : "inline";
    open = { tag, parent: open, kind, sample: false, leading, closed: false, close: undefined };
    elements.push(open);
    if (kind === "block") blockTagEnd = tag.end;
  }
  const unclosed = new Set<OpenElement>();
  for (let element = open; element; element = element.parent) unclosed.add(element);
  const ranges = elements
    .filter((element) => (element.close || unclosed.has(element)) && hidden(element, streaming))
    .flatMap((element): TextRange[] => (element.close ? [element.tag, element.close] : [element.tag]))
    .concat(partials)
    .sort((first, second) => first.start - second.start);
  const sampleLines = elements
    .filter((element) => element.tag.wrapper && element.tag.attributed && inHtmlSample(element, streaming))
    .map((element) => firstLine(body.slice(element.tag.start)));
  return { ranges, sampleLines };
}

function inlineWrapperEnd(source: string, streaming: boolean): { open: HtmlTag; close?: HtmlTag } | undefined {
  const open = htmlTagAt(source, 0, false);
  if (!open?.wrapper || !open.attributed || open.closing) return undefined;
  if (!streaming && !source.toLowerCase().includes(`</${open.name}`, open.end)) return undefined;
  let depth = 0;
  for (const tag of htmlTags(source, false)) {
    if (tag.name === "br") continue;
    if (!tag.wrapper) return undefined;
    if (tag.name === open.name) depth += tag.closing ? -1 : 1;
    if (depth === 0) return { open, close: tag };
  }
  return streaming ? { open } : undefined;
}

const streamingLexers = new WeakSet<Lexer>();
const sampleLinesOf = new WeakMap<Lexer, readonly string[]>();

function firstLine(source: string): string {
  const end = source.indexOf("\n");
  return end === -1 ? source : source.slice(0, end);
}

function startsInSample(lexer: Lexer, source: string): boolean {
  const line = firstLine(source);
  return sampleLinesOf.get(lexer)?.some((sample) => sample.startsWith(line) || line.startsWith(sample)) === true;
}

export const replyWrapperTags: MarkedExtension = {
  tokenizer: {
    html(source) {
      const line = /^ {0,3}(<(?:div|p)\s[^\n]*)/iu.exec(source)?.[1];
      if (!line || startsInSample(this.lexer, line)) return false;
      return inlineWrapperEnd(line, streamingLexers.has(this.lexer)) ? undefined : false;
    },
  },
  extensions: [
    {
      name: "inlineWrapper",
      level: "inline",
      start: (source) => WRAPPER_START.exec(source)?.index,
      tokenizer(source): InlineWrapperToken | undefined {
        if (!WRAPPER_START.test(source.slice(0, 6)) || this.lexer.state.inRawBlock) return;
        if (startsInSample(this.lexer, source)) return;
        const wrapper = inlineWrapperEnd(source, streamingLexers.has(this.lexer));
        if (!wrapper) return;
        const inner = source.slice(wrapper.open.end, wrapper.close?.start);
        const text = wrapper.close ? inner : inner.replace(/<\/[a-z]*$/iu, "");
        const raw = source.slice(0, wrapper.close?.end);
        return { type: "inlineWrapper", raw, text, tokens: this.lexer.inlineTokens(text) };
      },
    },
  ],
};

function hidesWrapperTag(token: Token): boolean {
  return token.type === "space" && token.raw.includes("<");
}

export function lexWrappedReply(
  parser: Marked,
  source: string,
  streaming?: { previous: readonly Token[] | undefined },
): TokensList | undefined {
  if (!source.includes("<")) return undefined;
  const body = source.replace(/\r\n?/gu, "\n");
  const tags = [...htmlTags(body, streaming !== undefined)];
  const { ranges, sampleLines } = wrapperTags(body, tags, streaming !== undefined);
  const inline = streaming && tags.some((tag) => tag.wrapper && tag.attributed);
  if (ranges.length === 0 && sampleLines.length === 0 && !inline && !streaming?.previous?.some(hidesWrapperTag))
    return undefined;
  const lexer = new parser.Lexer(parser.defaults);
  if (streaming) streamingLexers.add(lexer);
  if (sampleLines.length > 0) sampleLinesOf.set(lexer, sampleLines);
  let from = 0;
  for (const range of ranges) {
    lexer.blockTokens(body.slice(from, range.start), lexer.tokens);
    lexer.tokens.push({ type: "space", raw: body.slice(range.start, range.end) });
    from = range.end;
  }
  lexer.blockTokens(body.slice(from), lexer.tokens);
  for (const { src, tokens } of lexer.inlineQueue.splice(0)) lexer.inlineTokens(src, tokens);
  return lexer.tokens;
}

export function inlineWrapperCount(token: Token): number {
  if (!WRAPPER_START.test(token.raw)) return 0;
  let count = 0;
  void walkTokens([token], (child) => {
    if (child.type === "inlineWrapper") count += 1;
  });
  return count;
}

export function withoutWrapperTags(source: string): string {
  return source.replace(WRAPPER_TAG, (tag, attributes: string) => (WRAPPER_ATTRIBUTES.test(attributes) ? "" : tag));
}
