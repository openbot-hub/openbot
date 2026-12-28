import type { ConversationMessage } from "@openbot/contracts/ipc";
import { createSignal, createStore } from "solid-js";
import { messagePromptRequestKey, typedPromptAnswersKey } from "./conversation-keys";

const TYPED_PROMPT_ANSWERS_LIMIT = 50;

export function createTypedPromptAnswers() {
  const [typedPromptAnswers, setTypedPromptAnswers] = createStore<Record<string, Record<string, string>>>({});
  const [unsentPromptAnswers, setUnsentPromptAnswers] = createSignal<ReadonlySet<string>>(new Set());
  function settleTypedPromptAnswers(settled: (answersKey: string) => boolean): void {
    setUnsentPromptAnswers((unsent) => {
      const waiting = [...unsent].filter((key) => !settled(key));
      return waiting.length === unsent.size ? unsent : new Set(waiting);
    });
  }
  function keepTypedPromptAnswers(key: string, answers: Record<string, string> | undefined) {
    setTypedPromptAnswers((kept) => {
      if (!answers) {
        delete kept[key];
        return;
      }
      kept[key] = answers;
      for (const oldest of Object.keys(kept).slice(0, -TYPED_PROMPT_ANSWERS_LIMIT)) delete kept[oldest];
    });
    setUnsentPromptAnswers((unsent) => {
      if (unsent.has(key) === (answers !== undefined)) return unsent;
      const next = new Set(unsent);
      if (answers) next.add(key);
      else next.delete(key);
      return next;
    });
  }
  const [sending, setSending] = createStore<Record<string, number>>({});
  async function trackPromptAnswer(key: string, send: () => Promise<boolean>) {
    setSending((counts) => {
      counts[key] = (counts[key] ?? 0) + 1;
    });
    try {
      const accepted = await send();
      if (accepted) keepTypedPromptAnswers(key, undefined);
      return accepted;
    } finally {
      setSending((counts) => {
        const left = (counts[key] ?? 1) - 1;
        if (left) counts[key] = left;
        else delete counts[key];
      });
    }
  }
  return {
    unsentPromptAnswers,
    typedPromptAnswers,
    keepTypedPromptAnswers,
    trackPromptAnswer,
    closedPromptDrafts(
      serverId: string,
      ownerId: string,
      messages: readonly Pick<ConversationMessage, "turnId" | "questionPrompt">[],
    ) {
      const closed: { key: string; text: string }[] = [];
      for (const message of messages) {
        const prompt = message.questionPrompt;
        if (!prompt?.resolution || prompt.resolution.status === "answered") continue;
        const request = messagePromptRequestKey(message);
        if (!request) continue;
        const key = typedPromptAnswersKey(serverId, ownerId, request);
        const answers = typedPromptAnswers[key];
        if (!answers || sending[key]) continue;
        const text = prompt.questions
          .filter((q) => !q.isSecret)
          .map((q) => answers[q.id]?.trim())
          .filter(Boolean)
          .join("\n\n");
        if (text) closed.push({ key, text });
      }
      return closed;
    },
    settleTypedPromptAnswers,
    clearTypedPromptAnswers() {
      setTypedPromptAnswers((kept) => {
        for (const key of Object.keys(kept)) delete kept[key];
      });
      settleTypedPromptAnswers(() => true);
    },
  };
}
