import { answerField, answerFieldNames } from "@openbot/contracts/studio-answers";
import type { StudioAnswer } from "@openbot/contracts/studio-apps";

export interface StudioAnswersPage {
  answers: StudioAnswer[];
  next: number | null;
  total: number;
  stale: boolean;
}

export type ReadAnswers = (id: string, from: number) => Promise<StudioAnswersPage>;

export async function readAllAnswers(
  read: ReadAnswers,
  id: string,
): Promise<{ answers: StudioAnswer[]; stale: boolean }> {
  const answers: StudioAnswer[] = [];
  let stale = false;
  for (let from: number | null = 0; from !== null; ) {
    const page = await read(id, from);
    answers.push(...page.answers);
    stale ||= page.stale;
    from = page.next;
  }
  return { answers: answers.reverse(), stale };
}

export function shownAnswer(text: string): string {
  return text.split("\n").join(", ");
}

function sheetTime(at: number): string {
  const date = new Date(at);
  const two = (value: number) => String(value).padStart(2, "0");
  const day = [date.getFullYear(), two(date.getMonth() + 1), two(date.getDate())].join("-");
  return `${day} ${two(date.getHours())}:${two(date.getMinutes())}`;
}

export function answersTable(
  answers: readonly StudioAnswer[],
  headings: { time: string; test: string; yes: string },
): string {
  const names = answerFieldNames(answers);
  const tests = answers.some(({ test }) => test);
  const safe = (value: string) => (/^[=+@\t\r-]/u.test(value) && !Number.isFinite(Number(value)) ? `'${value}` : value);
  const cell = (raw: string) => {
    const value = safe(raw);
    return /[",\r\n]/u.test(value) ? `"${value.replaceAll('"', '""')}"` : value;
  };
  const rows = answers.map((answer) => [
    sheetTime(answer.at),
    ...(tests ? [answer.test ? headings.yes : ""] : []),
    ...names.map((name) => shownAnswer(answerField(answer, name))),
  ]);
  const top = [headings.time, ...(tests ? [headings.test] : []), ...names];
  return `\u{feff}${[top, ...rows].map((row) => row.map(cell).join(",")).join("\n")}\n`;
}
