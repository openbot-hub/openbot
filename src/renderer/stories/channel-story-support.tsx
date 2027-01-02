import {
  type AgentPromptQuestion,
  CHANNEL_ASSIGNMENT_LIMIT,
  CHANNEL_QUESTION_ID_PREFIX,
  type ChannelMessage,
  type ChannelTask,
  cancelEndsOtherChannelWork,
} from "@openbot/contracts/ipc";
import { sourceText } from "@openbot/i18n/source";
import { Button } from "@openbot/ui";
import type { AgentMessage, AgentProfile, ComposerAgent } from "@openbot/ui/data";
import type { ChannelWorker } from "@openbot/ui/features/channels/ChannelActivityIndicator";
import { ChannelAvatar } from "@openbot/ui/features/channels/ChannelAvatar";
import { type ChannelMessageWait, ChannelMessageWaitList } from "@openbot/ui/features/channels/ChannelMessageWaitList";
import { createChannelTaskCards } from "@openbot/ui/features/channels/ChannelTaskCard";
import { createMemo, createSignal, Show } from "solid-js";
import { fn } from "storybook/test";
import type { ConversationChannelSource } from "../src/features/conversation/conversation-types";
import { StoryConversation } from "./conversation-story-support";
import { requireFixture, STORY_AGENTS } from "./fixtures";

export const CHANNEL_STORY_CHIEF = requireFixture(STORY_AGENTS[0], "Story agent 0");
export const CHANNEL_STORY_RESEARCH = requireFixture(STORY_AGENTS[1], "Story agent 1");
export const CHANNEL_STORY_SALES = requireFixture(STORY_AGENTS[2], "Story agent 2");

const members = [CHANNEL_STORY_CHIEF, CHANNEL_STORY_RESEARCH, CHANNEL_STORY_SALES].map((agent) => ({
  agentId: agent.id,
}));

function storyCreatedAt(time: string) {
  return `2026-09-01T${time}:00`;
}

export function channelStoryAgentMessage(
  id: string,
  agentId: string,
  body: string,
  time: string,
  streaming = false,
): AgentMessage {
  return {
    id,
    author: "agent",
    senderAgentId: agentId,
    body,
    time,
    createdAt: storyCreatedAt(time),
    streaming,
    kind: "text",
  };
}

export function channelStoryMemberMessage(
  id: string,
  body: string,
  time: string,
  memberId = "member-self",
): AgentMessage {
  return {
    id,
    author: "you",
    senderMember: { id: memberId, name: memberId === "member-self" ? "You" : "Avery" },
    body,
    time,
    createdAt: storyCreatedAt(time),
    kind: "text",
  };
}

export const CHANNEL_STORY_MESSAGES: AgentMessage[] = [
  channelStoryAgentMessage(
    "m1",
    CHANNEL_STORY_CHIEF.id,
    "I read the brief. I will split it into three tasks.",
    "11:12",
  ),
  channelStoryAgentMessage(
    "m2",
    CHANNEL_STORY_CHIEF.id,
    "Sales Outbound takes the first, I take the other two.",
    "11:13",
  ),
  channelStoryMemberMessage("m3", "Good. Start with the numbers.", "12:59"),
  channelStoryAgentMessage(
    "m4",
    CHANNEL_STORY_SALES.id,
    "Last quarter closed 12% over plan. The detail is in the sheet.",
    "13:04",
  ),
  channelStoryMemberMessage("m5", "Can you add the regional split?", "13:05", "member-avery"),
  channelStoryAgentMessage("m6", CHANNEL_STORY_RESEARCH.id, "I am checking the source of the 12%…", "13:05", true),
];

export interface ChannelStoryPart {
  id: string;
  agentId: string;
  title: string;
  state: ChannelTask["state"];
  says?: string;
  error?: string;
  question?: { text: string; answer?: string };
}

export interface ChannelStoryWork {
  replyId: string;
  parts: readonly ChannelStoryPart[];
}

export interface ChannelStoryProps {
  work?: ChannelStoryWork;
  agents?: readonly AgentProfile[];
  name?: string;
  messages?: AgentMessage[];
  workers?: ChannelWorker[];
  stopped?: (Pick<ChannelTask, "id" | "ownerAgentId" | "instruction" | "error"> & Partial<ChannelTask>)[];
  archived?: boolean;
  scheduled?: boolean;
  activeTurnId?: string | null;
  unreadCount?: number;
  firstUnreadMessageId?: string | null;
  messageWaits?: {
    messageId: string;
    agents: readonly ComposerAgent[];
    waits: ChannelMessageWait[];
    working: string[];
  };
  prompt?: AgentPromptQuestion[];
}

function storyTask(task: Partial<ChannelTask> & Pick<ChannelTask, "id" | "ownerAgentId" | "instruction">): ChannelTask {
  return {
    channelId: "story-channel",
    rootTaskId: task.id,
    parentTaskId: null,
    requestMessageId: task.id,
    expectedResult: "",
    attachmentDraftIds: [],
    sourceMessageIds: [],
    dependencies: [],
    resources: [],
    state: "paused",
    assignmentCount: 1,
    error: null,
    revision: 1,
    ...task,
  };
}

function storyEntry(
  entry: Pick<ChannelMessage, "id" | "sequence" | "author"> & { text: string; createdAt?: string | undefined },
  taskId: string | null,
): ChannelMessage {
  const { text, createdAt, ...rest } = entry;
  return {
    ...rest,
    channelId: "story-channel",
    taskId,
    superseded: false,
    message: {
      id: entry.id,
      author: entry.author.kind === "member" ? "user" : "assistant",
      text,
      createdAt: createdAt ?? storyCreatedAt("09:15"),
      status: "completed",
    },
  };
}

function storyWork(work: ChannelStoryWork, requestMessageId: string, name: (id: string) => string) {
  const rootTaskId = `${work.replyId}-work`;
  const isDone = work.parts.every((part) => part.state === "completed");
  const tasks = [
    storyTask({
      id: rootTaskId,
      ownerAgentId: CHANNEL_STORY_CHIEF.id,
      instruction: "",
      requestMessageId,
      state: isDone ? "completed" : "running",
      assignmentCount: work.parts.length,
    }),
  ];
  const talk: ChannelMessage[] = [];
  const say = (taskId: string, agentId: string, text: string) =>
    talk.push(
      storyEntry(
        {
          id: `${taskId}-says`,
          sequence: 10_000 + talk.length,
          author: { kind: "agent", id: agentId, name: name(agentId) },
          text,
        },
        taskId,
      ),
    );
  for (const part of work.parts) {
    tasks.push(
      storyTask({
        id: part.id,
        rootTaskId,
        parentTaskId: rootTaskId,
        requestMessageId: work.replyId,
        ownerAgentId: part.agentId,
        instruction: part.title,
        state: part.state,
        error: part.error ?? null,
      }),
    );
    if (part.says) say(part.id, part.agentId, part.says);
    if (!part.question) continue;
    const questionId = `${part.id}-question`;
    tasks.push(
      storyTask({
        id: questionId,
        rootTaskId,
        parentTaskId: part.id,
        requestMessageId: `${CHANNEL_QUESTION_ID_PREFIX}${part.id}`,
        sourceMessageIds: [`${CHANNEL_QUESTION_ID_PREFIX}${part.id}`],
        ownerAgentId: CHANNEL_STORY_CHIEF.id,
        instruction: part.question.text,
        state: part.question.answer ? "completed" : "running",
      }),
    );
    if (part.question.answer) say(questionId, CHANNEL_STORY_CHIEF.id, part.question.answer);
  }
  return { rootTaskId, tasks, talk };
}

export function StoryChannelConversation(props: ChannelStoryProps) {
  const name = () => props.name ?? "Project room";
  const agents = () => props.agents ?? STORY_AGENTS;
  const agentName = (id: string | null) => agents().find((agent) => agent.id === id)?.name ?? "Unassigned";
  const messages = () => props.messages ?? CHANNEL_STORY_MESSAGES;
  const messageIds = createMemo(() => new Set(messages().map((message) => message.id)));
  const requestMessageId = createMemo(() => messages().findLast((message) => message.author === "you")?.id);
  const channelTask = (task: Parameters<typeof storyTask>[0]) =>
    storyTask({ requestMessageId: requestMessageId() ?? "", ...task });
  const [changes, setChanges] = createSignal<ReadonlyMap<string, Partial<ChannelTask>>>(new Map());
  const [limit, setLimit] = createSignal(CHANNEL_ASSIGNMENT_LIMIT);
  const change = async (id: string, next: Partial<ChannelTask>) => {
    setChanges((current) => new Map(current).set(id, next));
    return true;
  };
  const retryAt = Date.now() + 60_000;
  const work = createMemo(() => props.work && storyWork(props.work, requestMessageId() ?? "", agentName));
  const channelTasks = createMemo(() => {
    const retrying = props.scheduled
      ? [
          channelTask({
            id: "retrying",
            ownerAgentId: CHANNEL_STORY_RESEARCH.id,
            instruction: "Check the images for the launch post",
            state: "waiting",
            retry: { attempt: 1, limit: 3, at: retryAt },
          }),
        ]
      : [];
    return [...(props.stopped ?? []).map(channelTask), ...retrying, ...(work()?.tasks ?? [])].map((task) => ({
      ...task,
      ...changes().get(task.id),
    }));
  });
  const channelMessages = createMemo(() => [
    ...messages().map((message, sequence) => {
      const agentId = message.senderAgentId;
      return storyEntry(
        {
          id: message.id,
          sequence,
          author: agentId
            ? { kind: "agent", id: agentId, name: agentName(agentId) }
            : { kind: "member", id: "member-self", name: "You" },
          text: message.body,
          createdAt: message.createdAt,
        },
        message.id === props.work?.replyId ? (work()?.rootTaskId ?? null) : null,
      );
    }),
    ...(work()?.talk ?? []),
  ]);
  const [answered, setAnswered] = createSignal(false);
  const prompt = createMemo(() =>
    props.prompt && !answered()
      ? {
          type: "prompt" as const,
          requestId: "story-question",
          agentId: CHANNEL_STORY_CHIEF.id,
          threadId: "story-thread",
          turnId: "story-turn",
          questions: props.prompt,
        }
      : undefined,
  );
  const tasks = createChannelTaskCards({
    tasks: channelTasks,
    messages: channelMessages,
    drawn: (entry) => messageIds().has(entry.id),
    archived: () => props.archived === true,
    askingAgentIds: () => new Set(prompt() ? [CHANNEL_STORY_CHIEF.id] : []),
    agents,
    members: () => members,
    name: agentName,
    channelName: name,
    waitReason: () => undefined,
    canMove: () => true,
    pending: () => false,
    retrySupported: () => true,
    onResume: (id, agentId) =>
      change(id, { state: "running", error: null, ...(agentId ? { ownerAgentId: agentId } : {}) }),
    onCancel: () => (id) => change(id, { state: "cancelled" }),
    onStop: () => (id) => void change(id, { state: "paused", error: sourceText("error.backend.channelTaskStopped") }),
    cancelEndsOtherWork: (id) => cancelEndsOtherChannelWork(channelTasks(), id),
    assignmentLimit: () => ({
      limit: limit(),
      onLimit: async (next) => {
        setLimit(next);
        return true;
      },
    }),
    onRetry: (id, _revision, type) =>
      change(
        id,
        type === "retry-now"
          ? { state: "running", retry: undefined }
          : { state: "paused", error: sourceText("error.backend.channelTaskStopped"), retry: undefined },
      ),
  });
  const source: ConversationChannelSource = {
    id: "story-channel",
    name,
    readOnly: () => props.archived === true,
    author: (message) => {
      const agent = STORY_AGENTS.find((candidate) => candidate.id === message.senderAgentId);
      return { kind: "agent", name: agent?.name ?? "Former member", agent, avatarSeed: message.senderAgentId };
    },
    ownMessage: (message) => message.author === "you",
    workers: () => props.workers ?? [],
    memberThreadIds: () => new Set(),
    memberAgentIds: () => new Set(),
    browserOwner: () => null,
    workingTurns: () => [],
    interactionAgentName: () => undefined,
    replyView: () => ({ messages: [], tasks: [] }),
    voiceAgent: () => CHANNEL_STORY_CHIEF,
    HeaderTitle: () => (
      <Button variant="ghost" size="sm" class="conversation-title channel-title no-drag" aria-label="Channel settings">
        <ChannelAvatar members={members} agents={STORY_AGENTS} />
        <span class="channel-header-copy">
          <h1 class="conversation-title-heading">{name()}</h1>
          <span class="channel-header-title">Quarterly launch</span>
        </span>
      </Button>
    ),
    SettingsPane: () => null,
    MessageStatus: (status) => (
      <>
        <Show when={props.messageWaits?.messageId === status.messageId ? props.messageWaits : undefined}>
          {(shown) => (
            <ChannelMessageWaitList
              waits={shown().waits}
              agents={shown().agents}
              working={shown().working}
              onReassign={fn()}
            />
          )}
        </Show>
        <tasks.MessageTasks
          messageId={status.messageId}
          selectedTaskId={status.selectedTaskId}
          onOpenTask={status.onOpenTask}
        />
      </>
    ),
    AboveComposer: (selection) => (
      <tasks.OtherTasks selectedTaskId={selection.selectedTaskId} onOpenTask={selection.onOpenTask} />
    ),
    hasTask: (taskId) => channelTasks().some((task) => task.id === taskId),
    TaskPanel: tasks.TaskPanel,
    TaskBar: tasks.TaskBar,
    taskCardIds: tasks.cardIds,
    barCardIds: tasks.barCardIds,
    EmptyState: () => (
      <div class="channel-empty">
        <ChannelAvatar members={members} agents={STORY_AGENTS} />
        <h2>{name()}</h2>
        <p class="channel-empty-title">Quarterly launch</p>
        <p>Plan the launch post and check every number before it goes out.</p>
      </div>
    ),
  };
  return (
    <StoryConversation
      channel={source}
      agent={undefined}
      modelOptions={[]}
      mentionAgents={STORY_AGENTS.slice(0, 3)}
      messages={messages()}
      activeTurnId={props.activeTurnId ?? null}
      unreadCount={props.unreadCount ?? 0}
      firstUnreadMessageId={props.firstUnreadMessageId ?? null}
      prompt={prompt()}
      onAnswerPrompt={async () => {
        setAnswered(true);
        return true;
      }}
    />
  );
}
