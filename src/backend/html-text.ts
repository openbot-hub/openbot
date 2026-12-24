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

function decodeText(text: string): string {
  return text
    .replace(/&nbsp;/gu, " ")
    .replace(/&lt;/gu, "<")
    .replace(/&gt;/gu, ">")
    .replace(/&quot;/gu, '"')
    .replace(/&#39;/gu, "'")
    .replace(/&amp;/gu, "&");
}

function linkAddress(tag: string): string | null {
  for (const match of tag.matchAll(/\s+([^\s=/>]+)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'<>\x60]+)))?/gu)) {
    if (match[1]?.toLowerCase() !== "href") continue;
    const address = (match[2] ?? match[3] ?? match[4] ?? "")
      .replace(/&(#x[0-9a-f]+|#\d+|amp|quot|apos|lt|gt|nbsp);/giu, (entity, body: string) => {
        if (body.startsWith("#")) {
          const hex = body[1]?.toLowerCase() === "x";
          const value = Number.parseInt(body.slice(hex ? 2 : 1), hex ? 16 : 10);
          return value > 0 && value <= 0x10ffff ? String.fromCodePoint(value) : entity;
        }
        return body.toLowerCase() === "apos" ? "'" : decodeText(entity.toLowerCase());
      })
      .trim();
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
  const end = html.lastIndexOf(">") + 1;
  for (const match of html
    .slice(0, end)
    .matchAll(/<\/?[a-z][\w:-]*(?=[\s/>])(?:[^"'<>]|"[^"]*"|'[^']*')*>|<[^>]+>/giu)) {
    const tag = match[0];
    text += decodeText(html.slice(at, match.index));
    at = match.index + tag.length;
    if (/^<a(?=[\s/>])/iu.test(tag)) {
      address = linkAddress(tag);
    } else if (/^<\/a\s*>$/iu.test(tag)) {
      if (address) text += ` (${address})`;
      address = null;
    } else if (/^(?:<br\s*\/?>|<\/(p|div|li|tr|h[1-6])>)$/iu.test(tag)) {
      text += "\n";
    }
  }
  return text + decodeText(html.slice(at));
}

export function htmlToText(html: string, options?: { keepLinkAddresses?: boolean }): string {
  const keepLinks = options?.keepLinkAddresses;
  const source = keepLinks ? (withoutComments(html).split("<!--", 1)[0] ?? "") : html;
  const visible = withoutElements(source, /<(style|script)/giu, (name) => `[^>]*>[\\s\\S]*?</${name}>`);
  const text = keepLinks
    ? textWithLinkAddresses(visible.replace(/<(?:style|script)\b[\s\S]*$/iu, ""))
    : decodeText(replaceTags(visible.replace(/<br\s*\/?>|<\/(p|div|li|tr|h[1-6])>/giu, "\n"), /<[^>]+>/gu, ""));
  return text.replace(/\n{3,}/gu, "\n\n").trim();
}
