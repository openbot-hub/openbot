import type { AgentMessage, AgentProfile } from "@openbot/ui/data";
import { agentFileActions, type OpenAgentFile } from "@openbot/ui/features/conversation/agent-file-actions";
import type { JSX } from "@solidjs/web";
import { QuestionPromptBubble, UiBlockPrompt } from "./conversation-cards";

interface ThreadQuestionCardOptions {
  agents: () => AgentProfile[];
  onSelectAgent: (agentId: string) => void;
  onOpenLink: (url: string) => void;
  onOpenFile?: OpenAgentFile | undefined;
  fileAgentId?: (() => string | undefined) | undefined;
}

export function createThreadQuestionCard(options: ThreadQuestionCardOptions) {
  return (message: AgentMessage): JSX.Element | undefined => {
    const prompt = message.questionPrompt;
    const resolution = prompt?.resolution;
    if (!prompt || !resolution) return undefined;
    const block = message.uiBlock?.state.status === "pending" ? undefined : message.uiBlock;
    const files = () => agentFileActions(options.onOpenFile, options.fileAgentId?.());
    return (
      <article data-chat-search-message={message.id} class="question-prompt-history-entry">
        {block ? (
          <UiBlockPrompt
            block={block}
            agents={options.agents()}
            onSelectAgent={options.onSelectAgent}
            onOpenLink={options.onOpenLink}
            onOpenSharedFile={files().onOpenSharedFile}
            onOpenWorkspaceFile={files().onOpenWorkspaceFile}
          />
        ) : (
          <QuestionPromptBubble
            questions={prompt.questions}
            resolution={resolution}
            onSubmit={async () => false}
            onOpenLink={options.onOpenLink}
            onOpenSharedFile={files().onOpenSharedFile}
            onOpenWorkspaceFile={files().onOpenWorkspaceFile}
          />
        )}
      </article>
    );
  };
}
