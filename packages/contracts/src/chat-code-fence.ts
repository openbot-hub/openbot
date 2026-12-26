const FENCE_LINE = /^( {0,3})(`{3,}|~{3,})(.*?)\r?$/u;
const MARKDOWN_FENCE_START = /^ {0,3}`{3,}[ \t]*(?:markdown|md)(?:[ \t][^\n`]*)?(?:\n|$)/iu;
const NESTING_LANGUAGES = new Set(["markdown", "md"]);
const FENCE_LABEL = /^(?:\w[\w#+.-]*(?:\s+(?:[\w-]+=(?:"[^"]*"|'[^']*'|[^\s"']\S*)|[^\s=]+\.[A-Za-z]\w{0,11}))*)?$/u;

interface FenceLine {
  indent: number;
  marker: string;
  info: string;
}

export interface RepairedCodeFence {
  raw: string;
  lang: string;
  text: string;
}

function fenceLine(line: string): FenceLine | null {
  const match = FENCE_LINE.exec(line);
  if (!match) return null;
  const marker = match[2] ?? "";
  const info = (match[3] ?? "").trim();
  if (marker.startsWith("`") && info.includes("`")) return null;
  return { indent: match[1]?.length ?? 0, marker, info };
}

function closesFence(line: FenceLine, open: FenceLine): boolean {
  return line.info === "" && line.marker[0] === open.marker[0] && line.marker.length >= open.marker.length;
}

function standardParseMisreadsOuterClose(lines: readonly string[], from: number, target: number): boolean {
  let open: FenceLine | null = null;
  for (let index = from; index < target; index += 1) {
    const fence = fenceLine(lines[index] ?? "");
    if (!fence) continue;
    if (!open) open = fence;
    else if (closesFence(fence, open)) open = null;
  }
  const outerClose = fenceLine(lines[target] ?? "");
  if (open || !outerClose) return false;
  for (let index = target + 1; index < lines.length; index += 1) {
    const fence = fenceLine(lines[index] ?? "");
    if (!fence) continue;
    if (closesFence(fence, outerClose)) return false;
    if (fence.info !== "") return true;
  }
  return true;
}

function nestedMarkdownFenceClose(lines: readonly string[], start: number): number | null {
  const open = fenceLine(lines[start] ?? "");
  const language = open?.info.split(/\s+/u)[0]?.toLowerCase() ?? "";
  if (!open?.marker.startsWith("`") || !NESTING_LANGUAGES.has(language)) return null;
  let depth = 0;
  let firstBareFence: number | null = null;
  for (let index = start + 1; index < lines.length; index += 1) {
    const fence = fenceLine(lines[index] ?? "");
    if (!fence?.marker.startsWith("`") || fence.marker.length < open.marker.length) continue;
    if (fence.info !== "") {
      depth += 1;
      continue;
    }
    firstBareFence ??= index;
    if (depth > 0) {
      depth -= 1;
      continue;
    }
    if (index === firstBareFence) return null;
    return standardParseMisreadsOuterClose(lines, firstBareFence + 1, index) ? index : null;
  }
  return null;
}

function withoutIndent(line: string, indent: number): string {
  const leading = /^ */u.exec(line)?.[0].length ?? 0;
  return line.slice(Math.min(leading, indent));
}

export function nestedMarkdownFence(source: string): RepairedCodeFence | null {
  if (!MARKDOWN_FENCE_START.test(source)) return null;
  const lines = source.split("\n");
  const close = nestedMarkdownFenceClose(lines, 0);
  if (close === null) return null;
  const opening = fenceLine(lines[0] ?? "");
  const indent = opening?.indent ?? 0;
  return {
    raw: lines.slice(0, close + 1).join("\n"),
    lang: opening?.info ?? "",
    text: lines
      .slice(1, close)
      .map((line) => withoutIndent(line, indent))
      .join("\n"),
  };
}

function textBeforeClosingBackticks(line: string, marker: string): string | null {
  const trimmed = line.trimEnd();
  if (!trimmed.endsWith(marker)) return null;
  const text = trimmed.slice(0, -marker.length);
  return !text.trim() || text.endsWith("`") || text.includes("```") ? null : text.trimEnd();
}

function everyFenceCloses(text: string): boolean {
  let open: FenceLine | null = null;
  for (const line of text.split("\n")) {
    const fence = fenceLine(line);
    if (!open) {
      open = fence;
      continue;
    }
    const closes = fence ? closesFence(fence, open) : textBeforeClosingBackticks(line, open.marker) !== null;
    if (closes) open = null;
    else if (fence?.info) return false;
  }
  return open === null;
}

export function sentCodeFence(source: string): RepairedCodeFence | null {
  const firstBreak = source.indexOf("\n");
  if (firstBreak === -1) return null;
  const firstLine = source.slice(0, firstBreak);
  const open = fenceLine(firstLine);
  if (!open?.marker.startsWith("`")) return null;
  const labelled = FENCE_LABEL.test(open.info);
  const code = labelled ? [] : [firstLine.slice(open.indent + open.marker.length).trimEnd()];
  for (let start = firstBreak + 1; start < source.length; ) {
    const nextBreak = source.indexOf("\n", start);
    const end = nextBreak === -1 ? source.length : nextBreak;
    const line = source.slice(start, end);
    const fence = fenceLine(line);
    if (fence && closesFence(fence, open)) return null;
    const lastText = textBeforeClosingBackticks(line, open.marker);
    code.push(withoutIndent(lastText ?? line, open.indent));
    if (lastText !== null) {
      if (!everyFenceCloses(source.slice(end + 1))) return null;
      return { raw: source.slice(0, end), lang: labelled ? open.info : "", text: code.join("\n") };
    }
    start = end + 1;
  }
  return null;
}

function holdsInnerFence(raw: string): boolean {
  if (!MARKDOWN_FENCE_START.test(raw)) return false;
  return raw
    .split("\n")
    .slice(1)
    .some((line) => {
      const fence = fenceLine(line);
      return fence !== null && fence.info !== "";
    });
}

export function settledBeforeNestedMarkdown(tokens: readonly { type: string; raw: string }[], settled: number): number {
  const nested = tokens.slice(0, settled).findIndex((token) => token.type === "code" && holdsInnerFence(token.raw));
  return nested === -1 ? settled : nested;
}
