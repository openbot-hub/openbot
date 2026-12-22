import assert from "node:assert/strict";
import { mkdir, writeFile } from "node:fs/promises";
import { resolve } from "node:path";
import { Deferred, Effect } from "effect";
import { MeetChatReplies } from "../src/backend/agent/meet-chat";

const output = resolve(import.meta.dirname, "../.openbot-build/meet-name-e2e");
const question = "what did we decide about the budget?";
const answered: readonly [agent: string, speech: string, participants?: string[]][] = [
  ["Jon", `Hey Jon, ${question}`, ["Jon Smith"]],
  ["Jon", `Hey John, ${question}`, ["Jon", "Alex"]],
  ["Jon", `John, ${question}`],
  ["Jon", `Hey John ${question}`],
  ["Jon", `Hey OpenBot, ${question}`, ["John Smith"]],
  ["Jon", `Hey openpot, ${question}`],
  ["Sara", `Hey Sarah, ${question}`],
  ["Mat", `Hey Matt, ${question}`],
  ["Ana", `Hey Anna, ${question}`],
  ["Eliot", `Hey Elliot, ${question}`],
  ["Mayko", `Hey Meiko, ${question}`],
  ["Mayko", `Hey Mako, ${question}`],
  ["Mayko", `Hey Majko, ${question}`],
  ["Marc", `Hey Mark, ${question}`],
  ["Erik", `Hey Eric, ${question}`],
  ["Sofia", `Hey Sophia, ${question}`],
  ["Lukas", `Hey Lucas, ${question}`],
  ["Filip", `Hey Philip, ${question}`],
  ["Niko", `Hey Nico, ${question}`],
  ["Izabel", `Hey Isabel, ${question}`],
  ["Aleksander", `Hey Alexander, ${question}`],
  ["Aron", `Hey Aaron, ${question}`],
  ["Tomas", `Hey Thomas, ${question}`],
  ["Kristina", `Hey Christina, ${question}`],
  ["Łukasz", `Hey Lukasz, ${question}`],
  ["Zoë", `Hey Zoe, ${question}`],
  ["Mayko · Sales", `Hey Meiko Sales, ${question}`, ["Mayko · Sales (You)"]],
  ["Mary-Ann", `Hey Mary Ann, ${question}`],
  ["🤖 Jon", `Hey Jon, ${question}`, ["🤖 Jon (You)"]],
];
const near = (agent: string, names: string[]) =>
  names.map((name): [string, string] => [agent, `Hey ${name}, ${question}`]);
const ignored: readonly [agent: string, speech: string, participants?: string[]][] = [
  ["Jon", `Hey John, ${question}`, ["Jon", "John Smith"]],
  ["Jon", `Hey John's team, ${question}`],
  ["Jon", `John said that the budget is final.`],
  ["Jon", `We asked John, ${question}`],
  ["Jon", `Hey John-Paul, ${question}`],
  ...near("Jon", ["Jan", "Joan", "Jen"]),
  ...near("Mat", ["Max", "mate", "Matteo"]),
  ...near("Sara", ["Zara", "Sarai"]),
  ...near("Ana", ["Anne", "Andy"]),
  ...near("Mayko", ["Mike", "maybe", "Marko"]),
  ...near("Marc", ["Mary", "Marco"]),
  ...near("Laura", ["Lara", "Lauren"]),
  ["Sofia", `Hey Sophie, ${question}`],
  ["Erik", `Hey Erika, ${question}`],
  ["Lukas", `Hey Luke, ${question}`],
  ["Will", `Well, ${question}`],
  ["Ben", "Hey, been thinking about the budget."],
  ["Kaan", "Hey, can you share your screen?"],
  ["Al", `All, ${question}`],
  ["राम", `Hey रमा, ${question}`],
];

const hear = Effect.fn("MeetNameE2E.hear")(function* (agent: string, speech: string, participants: string[] = []) {
  const posted: string[] = [];
  const finished = Deferred.makeUnsafe<void>();
  const replies = new MeetChatReplies({
    name: agent,
    clean: (text) => text,
    generate: () => Effect.succeed({ reply: "The budget is final." }),
    post: (text) => Effect.sync(() => void posted.push(text)),
    status: () => {},
    thinking: (active) => (active ? Effect.void : Deferred.succeed(finished, undefined)).pipe(Effect.asVoid),
  });
  replies.observeParticipants(participants);
  yield* replies.hear(speech, "Alex");
  yield* replies.hear("OpenBot, is this the control question?", "Sam");
  while (!posted.length || (yield* Deferred.poll(finished)) === undefined) yield* Effect.yieldNow;
  return posted.length;
});

const results = await Effect.runPromise(
  Effect.scoped(
    Effect.gen(function* () {
      const rows = [];
      for (const [cases, expected] of [
        [answered, 2],
        [ignored, 1],
      ] as const)
        for (const [agent, speech, participants] of cases) {
          const posts = yield* hear(agent, speech, participants);
          rows.push({ agent, speech, participants, expected: expected === 2, answered: posts === 2, posts });
        }
      return rows;
    }),
  ),
);
const failures = results.filter((row) => row.answered !== row.expected);
await mkdir(output, { recursive: true });
await writeFile(resolve(output, "report.json"), `${JSON.stringify({ failures, results }, null, 2)}\n`);
assert.deepEqual(failures, []);
process.stdout.write(`${results.length} spoken names checked\n`);
