import { useText } from "@openbot/ui/text";
import { createMemo, createSignal, Loading, Show } from "solid-js";
import { firstRunQuestion } from "../onboarding/first-run-profile";
import type { FirstTask } from "../onboarding/first-run-specialist-tasks";
import { QuestionPromptBubble } from "./conversation-cards";
import { useConversationViewScope } from "./conversation-scope";

export function AgentFirstTasks(props: { tasks: readonly FirstTask[] }) {
  const { t } = useText();
  const view = useConversationViewScope();
  const [skipped, setSkipped] = createSignal(false);
  const questions = createMemo(() => firstRunQuestion("first", t("onboarding.chat.agent.question"), props.tasks));

  async function answer(answers: Record<string, string[]>) {
    const label = answers.first?.[0];
    if (label) {
      const task = props.tasks.find((item) => item.label === label);
      return task ? view.sendCardMessage(task.send) : false;
    }
    setSkipped(true);
    view.setComposerFocusRequest((request) => request + 1);
    return true;
  }

  return (
    <Show when={!skipped()}>
      <Loading>
        <div class="first-chat-prompt agent-first-tasks">
          <QuestionPromptBubble
            questions={questions()}
            allowCustomAnswer={false}
            plainText
            resetOnSubmit
            onSubmit={answer}
            onOpenLink={(url) => void view.openExternalMessageUrl(url)}
          />
        </div>
      </Loading>
    </Show>
  );
}
