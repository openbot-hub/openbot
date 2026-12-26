const MATH_LABEL = /(?:^|[^$])\$\$(?!\$)(?=[^$"\n]*[\p{L}\p{N}\\])(?:\\.|[^$\\"\n])+\$\$(?!\$)/u;
const MATH_LABELS = new RegExp(MATH_LABEL, "gu");
const ADJACENT_DOLLAR = /\$(?=\$)/gu;
const LESS_THAN = /<(?!br\b)/giu;
const UNSAFE_TAG = /<(?!\/?(?:br|b|i|u|s|em|strong|sub|sup|small|code)\s*\/?>|[\s\d<|=.-]|$)/iu;
const GENERIC_DIAGRAM = /\b(?:class|er)Diagram/u;
const UNSAFE_GENERIC = /~[a-z][^~]*=/iu;

const MATH_LABEL_CSS = [
  "span > div:has(> .katex) { display: block !important; white-space: pre-wrap !important; text-align: center; }",
  "span > div > .katex { display: inline-block; vertical-align: middle; font: inherit; }",
  "span > div > .katex mi { text-transform: none; }",
  "span > div > .katex mi:not([mathvariant=normal]) { font-style: italic; }",
].join("\n");

export interface MermaidLabelConfig {
  htmlLabels: boolean;
  themeCSS?: string;
}

export async function drawMermaidSvg(
  source: string,
  draw: (source: string, labels: MermaidLabelConfig) => Promise<string>,
): Promise<string> {
  const formulas = mathSource(source);
  if (hasUnsafeTag(formulas)) return draw(plainSource(source), { htmlLabels: false });
  if (MATH_LABEL.test(source) && "MathMLElement" in globalThis) {
    try {
      return xmlSvg(await draw(formulas, { htmlLabels: true, themeCSS: MATH_LABEL_CSS }));
    } catch {
      return draw(plainSource(source), { htmlLabels: false });
    }
  }
  return draw(source, { htmlLabels: false });
}

function plainSource(source: string): string {
  return source.replace(ADJACENT_DOLLAR, "$\u200b");
}

function hasUnsafeTag(source: string): boolean {
  return UNSAFE_TAG.test(source) || (GENERIC_DIAGRAM.test(source) && UNSAFE_GENERIC.test(source));
}

function mathSource(source: string): string {
  return source.replace(MATH_LABELS, (label) => label.replace(LESS_THAN, "\\lt "));
}

function xmlSvg(markup: string): string {
  const svg = new DOMParser().parseFromString(markup, "text/html").querySelector("svg");
  return svg ? new XMLSerializer().serializeToString(svg) : markup;
}
