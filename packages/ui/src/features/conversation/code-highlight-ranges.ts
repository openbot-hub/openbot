interface CodePoint {
  line: number;
  column: number;
}

const CODE_LINE = ".message-code-line";

export function keepHighlightRanges(code: HTMLElement): (() => void) | undefined {
  const kept: { range: Range; start: CodePoint | undefined; end: CodePoint | undefined }[] = [];
  globalThis.CSS?.highlights?.forEach((highlight) => {
    highlight.forEach((range) => {
      if (!(range instanceof Range)) return;
      const start = codePoint(code, range.startContainer, range.startOffset);
      const end = codePoint(code, range.endContainer, range.endOffset);
      if (start || end) kept.push({ range, start, end });
    });
  });
  if (kept.length === 0) return undefined;
  return () => {
    for (const { range, start, end } of kept) {
      const from = start && textAt(code, start);
      const to = end && textAt(code, end);
      if (from) range.setStart(from.node, from.offset);
      if (to) range.setEnd(to.node, to.offset);
    }
  };
}

export function selectionEndsIn(element: HTMLElement): boolean {
  const selection = element.ownerDocument.getSelection();
  if (!selection || selection.isCollapsed) return false;
  return element.contains(selection.anchorNode) || element.contains(selection.focusNode);
}

function codePoint(code: HTMLElement, node: Node, offset: number): CodePoint | undefined {
  if (!code.contains(node)) return undefined;
  const element = node instanceof Element ? node : node.parentElement;
  const drawn = element?.closest(CODE_LINE);
  if (!drawn) return undefined;
  const before = document.createRange();
  before.setStart(drawn, 0);
  before.setEnd(node, offset);
  const rows = before.toString().split("\n");
  let line = rows.length - 1;
  for (const earlier of code.querySelectorAll(CODE_LINE)) {
    if (earlier === drawn) break;
    line += rowsOf(earlier).length;
  }
  return { line, column: rows.at(-1)?.length ?? 0 };
}

function textAt(code: HTMLElement, point: CodePoint): { node: Text; offset: number } | undefined {
  let first = 0;
  for (const drawn of code.querySelectorAll(CODE_LINE)) {
    const rows = rowsOf(drawn);
    if (point.line >= first + rows.length) {
      first += rows.length;
      continue;
    }
    let offset = rows.slice(0, point.line - first).reduce((length, row) => length + row.length + 1, point.column);
    const walker = document.createTreeWalker(drawn, NodeFilter.SHOW_TEXT);
    for (let node = walker.nextNode(); node; node = walker.nextNode()) {
      if (!(node instanceof Text)) continue;
      if (offset <= node.length) return { node, offset };
      offset -= node.length;
    }
    return undefined;
  }
  return undefined;
}

function rowsOf(drawn: Element): string[] {
  return (drawn.textContent ?? "").split("\n");
}
