import { blockChatMath, inlineChatMath } from "@openbot/contracts/chat-math";
import type { AppTranslate } from "@openbot/i18n";
import type { AgentMessage } from "@openbot/ui/data";
import { codeLanguageLabel } from "@openbot/ui/features/conversation/CodeBlock";
import { LONG_MESSAGE_CHARACTERS } from "@openbot/ui/features/conversation/MessageRendering";

const CODE_FENCE = /^[^\S\n]*(?:(?:>|[-*+]|\d+[.)])[^\S\n]*)*(?:```+|~~~+)[^\S\n]*([^\s`]*)/gmu;
const INDENTED_CODE = /^(?: {4}|\t)/mu;
const HTML_ENTITY = /&(?:#\d+|#x[\da-f]+|[a-z][a-z\d]*);/iu;
const MATH_START = /\$|\\[([]/gu;
const RENAMED_TAG = /@\[[^\]\r\n]+\]\((?:(?:agent|skill):|[a-z]+\+uri:)/u;
const ENCODED_CHARACTER = /%[\da-f]{2}/iu;
const TABLE = /^[ \t>]*\|?[ \t]*:?-+:?[ \t]*\|/mu;

function fenceLanguages(body: string): string[] {
  return [...body.matchAll(CODE_FENCE)].map((fence) => fence[1] ?? "");
}

function drawsMath(body: string): boolean {
  return [...body.matchAll(MATH_START)].some(({ index }) => {
    const source = body.slice(index);
    return inlineChatMath(source) !== null || blockChatMath(source) !== null;
  });
}

export function threadRowText(
  message: AgentMessage,
  quoted: { name: string; body: string } | undefined,
  t: AppTranslate,
): string {
  const { body } = message;
  const languages = fenceLanguages(body);
  if (languages.length === 0 && INDENTED_CODE.test(body)) languages.push("");
  const labels = languages.map((language) => codeLanguageLabel(language, t));
  if (labels.length > 0) labels.push(t("common.copy"));
  if (TABLE.test(body)) labels.push(t("chat.table.copyMarkdown"), t("chat.table.copyCsv"));
  if (body.length > LONG_MESSAGE_CHARACTERS) labels.push(t("chat.message.showFull"), t("chat.message.showLess"));
  const citations = (message.citations ?? []).flatMap((citation) => [
    String(citation.number),
    citation.label,
    citation.host ?? "",
    citation.url,
  ]);
  return [
    body,
    message.meetSpeaker ?? "",
    quoted?.name ?? "",
    quoted ? quoted.body || t("chat.message.attachment") : "",
    ...labels,
    ...citations,
  ].join(" ");
}

export function drawsOtherText(body: string, previewKind: (language: string) => unknown): boolean {
  return (
    HTML_ENTITY.test(body) ||
    body.includes("![") ||
    RENAMED_TAG.test(body) ||
    ENCODED_CHARACTER.test(body) ||
    drawsMath(body) ||
    fenceLanguages(body).some((language) => language.toLowerCase() === "math" || previewKind(language) !== null)
  );
}
