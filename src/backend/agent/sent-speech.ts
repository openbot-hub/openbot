interface SpokenCallLine {
  readonly role: "user" | "assistant";
  readonly text: string;
  readonly fromAnswer?: boolean;
}

export type LiveVoiceRepeat = "sent-part" | "late-words" | null;

export const requestWords = (text: string) =>
  text
    .toLocaleLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .trim();

function saysMoreThan(text: string, other: string): boolean {
  const said = requestWords(other);
  return requestWords(text)
    .split(" ")
    .some((word) => !said.includes(word));
}

export function isMostlyFrom(text: string, source: string): boolean {
  const known = new Set(requestWords(source).split(" "));
  const words = requestWords(text).split(" ");
  return words.filter((word) => known.has(word)).length * 2 > words.length;
}

export function voiceSpokeInPause(request: string, heard: readonly SpokenCallLine[]): boolean {
  const firstUserLine = heard.findIndex((line) => line.role === "user");
  const lastUserLine = heard.findLastIndex((line) => line.role === "user");
  if (heard.slice(firstUserLine, lastUserLine).some((line) => line.role === "assistant")) return true;
  const lastLine = heard[lastUserLine];
  return heard.at(-1)?.role === "assistant" && lastLine !== undefined && saysMoreThan(request, lastLine.text);
}

export class SentSpeech {
  #userLines: string[] = [];
  #openRequests: string[] = [];
  readonly #requests: string[] = [];
  #awaitsWordsOf: string | null = null;
  #askedForAll = false;

  send(request: string, heard: readonly SpokenCallLine[]): LiveVoiceRepeat {
    const late = this.#awaitsWordsOf !== null && startsWithUser(heard);
    if (heard.some((line) => line.fromAnswer)) {
      this.#userLines = [];
      this.#openRequests = [];
      this.#askedForAll = false;
    }
    const newLines = heard.filter((line) => line.role === "user").map((line) => line.text);
    const isNewTo = (lines: readonly string[]) => lines.every((line) => saysMoreThan(request, line));
    const saidBefore = !isNewTo([this.#userLines.join(" ")]) && isNewTo([...this.#openRequests, ...newLines]);
    const part = saidBefore || (this.#askedForAll && !newLines.length && isNewTo(this.#requests));
    if (newLines.length || heard.some((line) => line.fromAnswer)) this.#awaitsWordsOf = null;
    if (!saidBefore && isNewTo(newLines)) this.#awaitsWordsOf = request;
    this.#askedForAll ||= voiceSpokeInPause(request, heard);
    this.#userLines.push(...newLines);
    this.#openRequests.push(request);
    this.#requests.push(request);
    if (part) return "sent-part";
    return late ? "late-words" : null;
  }
}

function startsWithUser(heard: readonly SpokenCallLine[]): boolean {
  return heard.find((line) => line.role === "user" || line.fromAnswer)?.role === "user";
}
