export interface MarkdownLinkSource {
  raw: string;
  href: string;
}

interface WrittenLinkTarget {
  target: string;
  alternative: string | null;
}

const MARKDOWN_ESCAPABLE = /^[\p{P}\p{S}]/u;
const WINDOWS_PATH = /^(?:(?:file:\/\/(?:localhost)?\/|sandbox:)?[/\\]?[A-Za-z]:[/\\]|\\\\|~\\)/iu;
const BACKSLASH_SEPARATED_PATH = /^(?:(?:file:\/\/(?:localhost)?\/|sandbox:)?[/\\]?[A-Za-z]:\\|\\\\|~\\)/iu;
const SLASH_SEPARATED_DRIVE_PATH = /^[A-Za-z]:\//u;

export function writtenLinkTarget(link: MarkdownLinkSource): WrittenLinkTarget {
  const { href } = link;
  const written = textBeforeEscapes(link);
  if (written === href) return { target: href, alternative: null };
  if (!written.slice(2).includes("\\\\")) {
    if (BACKSLASH_SEPARATED_PATH.test(written)) return { target: written, alternative: null };
    if (SLASH_SEPARATED_DRIVE_PATH.test(written)) return { target: written, alternative: href };
  }
  const restored = written.replaceAll("\\\\", "\\");
  const mayBeWindowsPath = WINDOWS_PATH.test(written) || (!written.includes("/") && written.includes("\\."));
  return { target: href, alternative: mayBeWindowsPath && restored !== href ? restored : null };
}

function textBeforeEscapes({ raw, href }: MarkdownLinkSource): string {
  for (const match of raw.matchAll(/\]\(\s*<?/gu)) {
    const start = match.index + match[0].length;
    let index = start;
    let parsed = 0;
    while (parsed < href.length && index < raw.length) {
      if (raw[index] === "\\" && MARKDOWN_ESCAPABLE.test(raw.slice(index + 1, index + 3))) index += 1;
      if (raw[index] !== href[parsed]) break;
      index += 1;
      parsed += 1;
    }
    if (parsed === href.length) return raw.slice(start, index);
  }
  return href;
}
