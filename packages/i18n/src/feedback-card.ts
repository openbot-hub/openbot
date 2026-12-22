import { type FeedbackOutcome, parseFeedbackStatus } from "@openbot/contracts/feedback";
import { sourceText } from "./source-english";

export function feedbackCardText(title: string, outcome: FeedbackOutcome | null): string {
  if (!outcome) return sourceText("status.agent.feedbackSent", { title });
  if (outcome.kind === "known")
    return outcome.original === null
      ? sourceText("status.agent.feedbackKnown", { title })
      : sourceText("status.agent.feedbackKnownIssue", { issue: String(outcome.original), title });
  return outcome.version === null
    ? sourceText("status.agent.feedbackDone", { title })
    : sourceText("status.agent.feedbackDoneVersion", { version: outcome.version, title });
}

const VALUE = "\n";

function valueAndTitle(text: string, template: string): { value: string; title: string } | null {
  const [before = "", after = ""] = template.split(VALUE);
  if (!text.startsWith(before)) return null;
  const end = text.indexOf(after, before.length);
  return end < 0 ? null : { value: text.slice(before.length, end), title: text.slice(end + after.length) };
}

export function readFeedbackCardText(text: string): { title: string; outcome: FeedbackOutcome | null } {
  for (const [prefix, outcome] of [
    [sourceText("status.agent.feedbackSent", { title: "" }), null],
    [sourceText("status.agent.feedbackWithdrawn", { title: "" }), null],
    [sourceText("status.agent.feedbackKnown", { title: "" }), { kind: "known", original: null }],
    [sourceText("status.agent.feedbackDone", { title: "" }), { kind: "done", version: null }],
  ] as const)
    if (text.startsWith(prefix)) return { title: text.slice(prefix.length), outcome };
  const known = valueAndTitle(text, sourceText("status.agent.feedbackKnownIssue", { issue: VALUE, title: "" }));
  const done = valueAndTitle(text, sourceText("status.agent.feedbackDoneVersion", { version: VALUE, title: "" }));
  const status = known
    ? parseFeedbackStatus({ kind: "known", original: Number(known.value) })
    : done && parseFeedbackStatus({ kind: "done", version: done.value });
  return { title: (known ?? done)?.title ?? "", outcome: status && status.kind !== "open" ? status : null };
}
