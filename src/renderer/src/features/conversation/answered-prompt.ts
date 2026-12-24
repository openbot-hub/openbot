import type { AgentMessage } from "@openbot/ui/data";
import { createEffect, createMemo, createSignal } from "solid-js";
import type { ConversationProps } from "./conversation-types";

type Prompt = NonNullable<ConversationProps["prompt"]>;

const RECORD_WAIT_MS = 4_000;

interface PromptSource {
  prompt: () => Prompt | undefined;
  messages: () => readonly AgentMessage[];
  chat: () => string;
  turnRuns: (turnId: string) => boolean;
}

export interface AnsweredPrompt {
  untilRecorded: () => Prompt | undefined;
  answeredHere: () => Prompt | undefined;
  noteAnswer: (prompt: Prompt | undefined) => void;
}

const samePrompt = (left: Prompt, right: Prompt): boolean =>
  left.turnId === right.turnId && String(left.requestId) === String(right.requestId);

function recorded(prompt: Prompt, messages: readonly AgentMessage[]): boolean {
  return messages.some(
    ({ turnId, questionPrompt }) =>
      turnId === prompt.turnId &&
      questionPrompt?.resolution &&
      String(questionPrompt.requestId) === String(prompt.requestId),
  );
}

export function createAnsweredPrompt(source: PromptSource): AnsweredPrompt {
  const [givenUp, setGivenUp] = createSignal<Prompt>();
  let answered: Prompt | undefined;
  const last = createMemo<{ prompt: Prompt; chat: string; closed: boolean } | undefined>((previous) => {
    const prompt = source.prompt();
    const chat = source.chat();
    if (prompt) return { prompt, chat, closed: false };
    if (!previous || previous.chat !== chat || givenUp() === previous.prompt) return undefined;
    if (!source.turnRuns(previous.prompt.turnId) || recorded(previous.prompt, source.messages())) return undefined;
    return previous.closed ? previous : { ...previous, closed: true };
  });
  const closed = () => {
    const current = last();
    return current?.closed ? current.prompt : undefined;
  };
  createEffect(closed, (prompt) => {
    if (!prompt) return;
    const timer = window.setTimeout(() => setGivenUp(() => prompt), RECORD_WAIT_MS);
    return () => window.clearTimeout(timer);
  });
  return {
    untilRecorded: () => last()?.prompt,
    answeredHere: () => {
      const prompt = closed();
      return prompt && answered && samePrompt(prompt, answered) ? prompt : undefined;
    },
    noteAnswer: (prompt) => {
      answered = prompt;
    },
  };
}
