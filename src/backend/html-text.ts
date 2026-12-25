export function withoutComments(html: string): string {
  let kept = "";
  let at = 0;
  for (;;) {
    const start = html.indexOf("<!--", at);
    const end = start === -1 ? -1 : html.indexOf("-->", start + 4);
    if (end === -1) return kept + html.slice(at);
    kept += html.slice(at, start);
    at = end + 3;
  }
}

export function withoutElements(html: string, opening: RegExp, restPattern: (name: string) => string): string {
  const rests = new Map<string, RegExp | null>();
  let kept = "";
  let at = 0;
  for (const match of html.matchAll(opening)) {
    if (match.index < at) continue;
    const name = (match[1] ?? "").toLowerCase();
    const known = rests.get(name);
    if (known === null) continue;
    const rest = known ?? new RegExp(restPattern(name), "iuy");
    rest.lastIndex = match.index + match[0].length;
    const closed = rest.test(html);
    rests.set(name, closed ? rest : null);
    if (!closed) continue;
    kept += html.slice(at, match.index);
    at = rest.lastIndex;
  }
  return kept + html.slice(at);
}

export function replaceTags(html: string, tag: RegExp, replacement: string): string {
  const end = html.lastIndexOf(">") + 1;
  return html.slice(0, end).replace(tag, replacement) + html.slice(end);
}

const NAMED_ENTITIES: Readonly<Record<string, string>> = {
  amp: "&",
  lt: "<",
  gt: ">",
  quot: '"',
  apos: "'",
  nbsp: " ",
  ndash: "–",
  mdash: "—",
  hellip: "…",
  rsquo: "’",
  lsquo: "‘",
  rdquo: "”",
  ldquo: "“",
  copy: "©",
  reg: "®",
  trade: "™",
  euro: "€",
  bull: "•",
  middot: "·",
  zwnj: "",
  zwj: "",
  shy: "",
};

function codePointText(value: number): string {
  return Number.isInteger(value) && value > 0 && value <= 0x10ffff ? String.fromCodePoint(value) : "";
}

export function decodeEntities(text: string): string {
  return text.replace(/&(#x[0-9a-f]+|#\d+|[a-z][a-z0-9]*);/giu, (entity, body: string) => {
    if (body.startsWith("#x") || body.startsWith("#X")) return codePointText(Number.parseInt(body.slice(2), 16));
    if (body.startsWith("#")) return codePointText(Number.parseInt(body.slice(1), 10));
    return NAMED_ENTITIES[body.toLowerCase()] ?? entity;
  });
}

function linkAddress(tag: string): string | null {
  for (const match of tag.matchAll(/\s+([^\s=/>]+)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'<>\x60]+)))?/gu)) {
    if (match[1]?.toLowerCase() !== "href") continue;
    const address = decodeEntities(match[2] ?? match[3] ?? match[4] ?? "").trim();
    if (!/^(?:https?:\/\/|mailto:).+/iu.test(address) || /[\s<>]/u.test(address) || !URL.canParse(address)) return null;
    if (Array.from(address).some((char) => char.charCodeAt(0) < 32 || char.charCodeAt(0) === 127)) return null;
    return address;
  }
  return null;
}

function textWithLinkAddresses(html: string): string {
  let at = 0;
  let text = "";
  let address: string | null = null;
  let labelStart = 0;
  const end = html.lastIndexOf(">") + 1;
  for (const match of html
    .slice(0, end)
    .matchAll(/<\/?[a-z][\w:-]*(?=[\s/>])(?:[^"'<>]|"[^"]*"|'[^']*')*>|<[^>]+>/giu)) {
    const tag = match[0];
    text += decodeEntities(html.slice(at, match.index));
    at = match.index + tag.length;
    if (/^<a(?=[\s/>])/iu.test(tag)) {
      address = linkAddress(tag);
      labelStart = text.length;
    } else if (/^<\/a\s*>$/iu.test(tag)) {
      if (address && text.slice(labelStart).trim() !== address) text += ` (${address})`;
      address = null;
    } else if (/^(?:<br\s*\/?>|<\/(p|div|li|tr|h[1-6])>)$/iu.test(tag)) {
      text += "\n";
    }
  }
  return text + decodeEntities(html.slice(at));
}

export function htmlToText(html: string, options?: { keepLinkAddresses?: boolean }): string {
  const keepLinks = options?.keepLinkAddresses;
  const source = keepLinks ? (withoutComments(html).split("<!--", 1)[0] ?? "") : html;
  const visible = withoutElements(source, /<(style|script)/giu, (name) => `[^>]*>[\\s\\S]*?</${name}>`);
  const text = keepLinks
    ? textWithLinkAddresses(visible.replace(/<(?:style|script)\b[\s\S]*$/iu, ""))
    : decodeEntities(replaceTags(visible.replace(/<br\s*\/?>|<\/(p|div|li|tr|h[1-6])>/giu, "\n"), /<[^>]+>/gu, ""));
  return text.replace(/\n{3,}/gu, "\n\n").trim();
}
