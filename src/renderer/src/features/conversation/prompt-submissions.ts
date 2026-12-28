import type { UiBlockState } from "@openbot/contracts/ui-blocks";
import type { SentQuestionAnswers } from "@openbot/ui/components/QuestionPromptBubble";
import { createSignal } from "solid-js";
import type { PromptAnswer, PromptAnswerOptions } from "./conversation-types";

export interface PromptSubmission {
  answers: Record<string, string[]>;
  state: UiBlockState | undefined;
  accepted: Promise<boolean>;
  failure: unknown;
}

export function createPromptSubmissions() {
  const submissions = new Map<string, PromptSubmission>();
  const [shown, setShown] = createSignal<ReadonlyMap<string, PromptSubmission>>(new Map());
  const show = () => setShown(new Map(submissions));
  return {
    promptSubmissionOf: (key: string) => shown().get(key),
    sentAnswersOf(key: string): SentQuestionAnswers | undefined {
      const submission = shown().get(key);
      return submission && { answers: submission.answers, accepted: () => submission.accepted };
    },
    submitPromptAnswers(
      key: string,
      answers: Record<string, string[]>,
      options: PromptAnswerOptions | undefined,
      send: PromptAnswer,
    ): Promise<boolean> {
      if (submissions.has(key)) return send(answers, options);
      const submission: PromptSubmission = {
        answers,
        state: options?.state,
        accepted: Promise.resolve(false),
        failure: undefined,
      };
      const report = options?.onError;
      const observed = report && {
        ...options,
        onError(cause: unknown) {
          submission.failure = cause;
          report(cause);
        },
      };
      async function deliver() {
        try {
          return await send(answers, observed ?? options);
        } finally {
          submissions.delete(key);
          show();
        }
      }
      submissions.set(key, submission);
      submission.accepted = deliver();
      show();
      return submission.accepted;
    },
  };
}
