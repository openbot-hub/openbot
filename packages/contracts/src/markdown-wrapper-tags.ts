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
const TEXT_LEVEL_ELEMENTS = new Set(
  "a abbr audio b button canvas code del em font i ins kbd label mark picture q s small span strike strong sub sup svg u video".split(
    " ",
  ),
);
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

const TAG = /<(\/?)([a-z][a-z0-9-]*)(?=[\s/>])((?:[^<>"']|"[^"]*"|'[^']*')*)>/iuy;
const PARTIAL_TAG = /<(\/?)([a-z]*)((?:\s+(?:[a-z]*|(?:dir|style|align)\b[^<>]*))?)$/iuy;
const FENCE_START = /(?:[ \t>]|[-*+][ \t]|\d{1,9}[.)][ \t])*(`{3,}(?=[^`\n]*(?:\n|$))|~{3,})/uy;
const WRAPPER_TAG = /<\/?(?:div|p|span)(?=[\s>])((?:[^<>"']|"[^"]*"|'[^']*')*)>/giu;
const WRAPPER_START = /<(?:div|p|span)\s/iu;
const ONLY_WRAPPER_TAGS = /^(?:[ \t]*<\/?(?:div|p|span)(?=[\s>])(?:[^<>"'\n]|"[^"\n]*"|'[^'\n]*')*>)*[ \t]*(?:\n|$)/iu;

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
  end: number | undefined;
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
  if (element.kind === "other") return element.end !== undefined || (streaming && element.leading);
  return element.sample && (element.end !== undefined || element.kind === "block");
}

function hidden(element: OpenElement, streaming: boolean): boolean {
  for (let open: OpenElement | undefined = element; open; open = open.parent) {
    if (holdsSample(open, streaming)) return false;
    if (open.kind === "block" && !open.close && !streaming) return false;
  }
  return element.kind === "block";
}

function outerSample(element: OpenElement, streaming: boolean): OpenElement | undefined {
  let sample: OpenElement | undefined;
  for (let open: OpenElement | undefined = element; open; open = open.parent)
    if (holdsSample(open, streaming)) sample = open;
  return sample;
}

function sampleRange(body: string, sample: OpenElement, end: number): TextRange[] {
  const start = sample.tag.start;
  if (start > 0 && body[start - 1] !== "\n") return [];
  if (sample.end !== undefined && !body.slice(start, sample.end).includes("\n")) return [];
  const interrupts = !TEXT_LEVEL_ELEMENTS.has(sample.tag.name);
  if (!interrupts && start > 0 && !/\n[ \t]*\n$/u.test(body.slice(0, start))) return [];
  const lineEnd = sample.end === undefined ? -1 : body.indexOf("\n", sample.end);
  return [{ start, end: lineEnd === -1 ? end : lineEnd }];
}

function wrapperTags(
  body: string,
  tags: readonly HtmlTag[],
  streaming: boolean,
): { hidden: TextRange[]; samples: TextRange[] } {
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
      element.end = tag.end;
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
    open = { tag, parent: open, kind, sample: false, leading, end: undefined, close: undefined };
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
  const end = partials[0]?.start ?? body.length;
  const outer = new Set<OpenElement>();
  for (const element of elements) {
    const sample = element.tag.wrapper && element.tag.attributed ? outerSample(element, streaming) : undefined;
    if (sample) outer.add(sample);
  }
  const samples = [...outer].flatMap((sample) => sampleRange(body, sample, end));
  const starts = [...ranges, ...samples].map(({ start }) => start);
  for (const range of samples) range.end = Math.min(range.end, ...starts.filter((start) => start > range.start));
  return { hidden: ranges, samples };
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
const sampleLexers = new WeakSet<Lexer>();

function insideHtmlElement(before: readonly Token[], rest: string): boolean {
  const open: string[] = [];
  for (const token of before) {
    const tag = token.type === "html" ? htmlTagAt(token.raw, 0, false) : undefined;
    if (!tag || VOID_ELEMENTS.has(tag.name)) continue;
    if (!tag.closing) open.push(tag.name);
    else if (open.includes(tag.name)) open.splice(open.lastIndexOf(tag.name));
  }
  const after = rest.toLowerCase();
  return open.some((name) => after.includes(`</${name}`));
}

export const replyWrapperTags: MarkedExtension = {
  tokenizer: {
    html(source) {
      const line = /^ {0,3}(<(?:div|p)\s[^\n]*)/iu.exec(source)?.[1];
      if (!line || sampleLexers.has(this.lexer)) return false;
      return inlineWrapperEnd(line, streamingLexers.has(this.lexer)) ? undefined : false;
    },
  },
  extensions: [
    {
      name: "inlineWrapper",
      level: "inline",
      start: (source) => WRAPPER_START.exec(source)?.index,
      tokenizer(source, tokens): InlineWrapperToken | undefined {
        if (!WRAPPER_START.test(source.slice(0, 6)) || this.lexer.state.inRawBlock) return;
        if (sampleLexers.has(this.lexer)) return;
        const wrapper = inlineWrapperEnd(source, streamingLexers.has(this.lexer));
        if (!wrapper) return;
        const inner = source.slice(wrapper.open.end, wrapper.close?.start);
        const text = wrapper.close ? inner : inner.replace(/<\/[a-z]*$/iu, "");
        const raw = source.slice(0, wrapper.close?.end);
        if (insideHtmlElement(tokens, source.slice(raw.length))) return;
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
  const { hidden, samples } = wrapperTags(body, tags, streaming !== undefined);
  const inline = streaming && tags.some((tag) => tag.wrapper && tag.attributed);
  if (hidden.length + samples.length === 0 && !inline && !streaming?.previous?.some(hidesWrapperTag)) return undefined;
  const lexer = new parser.Lexer(parser.defaults);
  if (streaming) streamingLexers.add(lexer);
  const sampleText = new Set<Lexer["inlineQueue"][number]>();
  let from = 0;
  for (const range of [...hidden, ...samples].sort((first, second) => first.start - second.start)) {
    lexer.blockTokens(body.slice(from, range.start), lexer.tokens);
    const text = body.slice(range.start, range.end);
    if (hidden.includes(range)) {
      lexer.tokens.push({ type: "space", raw: text });
    } else {
      const queued = lexer.inlineQueue.length;
      sampleLexers.add(lexer);
      lexer.blockTokens(text, lexer.tokens);
      sampleLexers.delete(lexer);
      for (const entry of lexer.inlineQueue.slice(queued)) sampleText.add(entry);
    }
    from = range.end;
  }
  lexer.blockTokens(body.slice(from), lexer.tokens);
  for (const entry of lexer.inlineQueue.splice(0)) {
    if (sampleText.has(entry)) sampleLexers.add(lexer);
    lexer.inlineTokens(entry.src, entry.tokens);
    sampleLexers.delete(lexer);
  }
  return lexer.tokens;
}

export function inlineWrapperCount(token: Token): number {
  if (!WRAPPER_START.test(token.raw)) return 0;
  const wrappers: Token[] = [];
  void walkTokens([token], (child) => {
    if (child.type === "inlineWrapper") wrappers.push(child);
  });
  return wrappers.length;
}

export function withoutWrapperTags(source: string): string {
  return source.replace(WRAPPER_TAG, (tag, attributes: string) => (WRAPPER_ATTRIBUTES.test(attributes) ? "" : tag));
}
