const UNSPACED =
  "\\p{Script=Han}\\p{Script=Hiragana}\\p{Script=Katakana}\\p{Script=Thai}\\p{Script=Lao}\\p{Script=Khmer}\\p{Script=Myanmar}";
const UNSPACED_WORD = new RegExp(`[${UNSPACED}]`, "u");
const WORD = new RegExp(`[${UNSPACED}]|[^\\s.,!?;:…"'“”‘’()、。，！？：；${UNSPACED}]+`, "gu");
const SENTENCE = /[^.!?。！？\n]*(?:[.!?](?!\s|$)[^.!?。！？\n]*)*[.!?。！？\n]*\s*/gu;
const UNSPACED_WEIGHT = 0.4;
const MIN_ECHO_WORDS = 5;

const wordsOf = (text: string): string[] => text.toLocaleLowerCase().match(WORD) ?? [];
const sentencesOf = (text: string): string[] => text.match(SENTENCE)?.filter(Boolean) ?? [];

interface Spoken {
  words: readonly string[];
  starts: readonly number[];
}

function spokenIn(reply: string): Spoken {
  const words: string[] = [];
  const starts: number[] = [];
  for (const sentence of sentencesOf(reply)) {
    starts.push(words.length);
    words.push(...wordsOf(sentence));
  }
  return { words, starts };
}

function startsSentence(said: readonly string[], { words, starts }: Spoken): boolean {
  return said.length > 0 && starts.some((start) => said.every((word, at) => word === words[start + at]));
}

function isEcho(said: readonly string[], spoken: Spoken): boolean {
  const count = said.reduce((sum, word) => sum + (UNSPACED_WORD.test(word) ? UNSPACED_WEIGHT : 1), 0);
  return count >= MIN_ECHO_WORDS && startsSentence(said, spoken);
}

export function isStartOfReplySentence(text: string, reply: string): boolean {
  return startsSentence(wordsOf(text), spokenIn(reply));
}

export function withoutReplyEcho(text: string, reply: string): string {
  const spoken = spokenIn(reply);
  const sentences = sentencesOf(text);
  const words = sentences.map(wordsOf);
  let own = "";
  for (let first = 0; first < sentences.length; first += 1) {
    let end = startsSentence(words[first] ?? [], spoken) ? sentences.length : first;
    while (end > first && !isEcho(words.slice(first, end).flat(), spoken)) end -= 1;
    if (end > first) first = end - 1;
    else own += sentences[first];
  }
  return own;
}
