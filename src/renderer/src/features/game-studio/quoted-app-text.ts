const LONGEST_QUOTE = 2_000;

export function quotedAppText(text: string): string {
  return text
    .slice(0, LONGEST_QUOTE)
    .split(/\r\n|\r|\n/u)
    .map((line) => `> ${line}`)
    .join("\n");
}
