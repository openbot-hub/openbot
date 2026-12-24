interface TextRange {
  start: number;
  end: number;
}

const LONGEST_PATH = 1024;
const POSIX_ROOTS = "Users|home|root|tmp|var|opt|mnt|media|Volumes|srv|private|etc|usr";
const PATH_START = String.raw`(?:file:\/\/\/?(?:[A-Za-z]:)?|[A-Za-z]:[\\/]|\\{2,4}[^\\/\s:]+\\{1,2}(?=[^\\/\s])|~[\\/]|\/(?:${POSIX_ROOTS})\/)`;
const WEB_ADDRESS = String.raw`(?<![A-Za-z0-9+.-])(?!file:)[A-Za-z][A-Za-z0-9+.-]{1,31}:\/\/[^\s<>"${"`"})\]]*`;
const ANOTHER_ADDRESS = String.raw`\s\S*(?:[A-Za-z][A-Za-z0-9+.-]{1,31}:\/\/|(?<=\s)(?:~?[\/]|[A-Za-z]:[\/]))`;
const ANGLE_LINK_TARGET = String.raw`(?<=\]\(<)(?![^<>\r\n]{0,${LONGEST_PATH}}?${ANOTHER_ADDRESS})(?<angle>${PATH_START}[^<>\r\n]{0,${LONGEST_PATH}})(?=>)`;
const LINK_TARGET = String.raw`(?<=\]\()(?![^<>"\r\n]{0,${LONGEST_PATH}}?${ANOTHER_ADDRESS})(?<link>${PATH_START}(?:[^()<>"\r\n]|\([^()<>"\r\n]{0,256}\)){0,${LONGEST_PATH}})(?=\))`;
const COMMAND_IN_CODE = String.raw`(?![^${"`"}\r\n]{0,${LONGEST_PATH}}?(?:\s-+\p{L}|[\\/]s?bin[\\/]|\.\p{L}[\p{L}\p{N}]*\s|${ANOTHER_ADDRESS}))`;
const FILE_IN_CODE = String.raw`(?=[^${"`"}\r\n]{0,${LONGEST_PATH}}\.\p{L}[\p{L}\p{N}]*(?:[:#][^\s${"`"}]*)?${"`"})`;
const CODE_SPAN = String.raw`(?<=(?<!${"`"})${"`"})${COMMAND_IN_CODE}${FILE_IN_CODE}(?<code>${PATH_START}[^${"`"}\r\n]{0,${LONGEST_PATH}})(?=${"`"}(?!${"`"}))`;
const PLAIN_PATH = String.raw`(?<![^\s([<"'${"`"}*|“«‘：，。；、（「『【《])(?<plain>${PATH_START}[^\s<>"${"`"}|*?[\],;:“”«»，。；、」』】》]{0,${LONGEST_PATH}})`;
const PATHS = new RegExp([WEB_ADDRESS, ANGLE_LINK_TARGET, LINK_TARGET, CODE_SPAN, PLAIN_PATH].join("|"), "gu");
const SENTENCE_END = /[.)'’!}）]+$/u;
const PLACE_IN_FILE = /^(?::\d+(?::\d+)?|#L?\d[\w-]*)$/u;

function localPathRanges(text: string): TextRange[] {
  const ranges: TextRange[] = [];
  for (const match of text.matchAll(PATHS)) {
    const { angle, link, code, plain } = match.groups ?? {};
    const path = angle ?? link ?? code ?? plain?.replace(SENTENCE_END, "");
    if (path) ranges.push({ start: match.index, end: match.index + path.length });
  }
  return ranges;
}

export function isFullNameInLocalPath(text: string): (start: number, end: number) => boolean {
  let ranges: TextRange[] | undefined;
  return (start, end) => {
    ranges ??= localPathRanges(text);
    const path = ranges.find((range) => range.start <= start && end <= range.end);
    return path !== undefined && startsName(text, path, start) && endsName(text, path, end);
  };
}

function startsName(text: string, path: TextRange, start: number): boolean {
  return start === path.start || isSeparator(text.charAt(start - 1)) || isSeparator(text.charAt(start));
}

function endsName(text: string, path: TextRange, end: number): boolean {
  return (
    end === path.end ||
    isSeparator(text.charAt(end)) ||
    isSeparator(text.charAt(end - 1)) ||
    PLACE_IN_FILE.test(text.slice(end, path.end))
  );
}

function isSeparator(character: string): boolean {
  return character === "/" || character === "\\";
}
