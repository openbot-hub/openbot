import type { AgentTask, QueueDeliveryStatus } from "@openbot/contracts/ipc";
import type { AgentMessage, AgentProfile } from "@openbot/ui/data";
import type { Meta, StoryObj } from "storybook-solidjs-vite";
import { StoryConversation } from "./conversation-story-support";
import { requireFixture, STORY_AGENTS } from "./fixtures";

const meta = {
  title: "Conversation/Agent task cards",
  parameters: { layout: "fullscreen", a11y: { test: "error" } },
} satisfies Meta;

export default meta;
type Story = StoryObj<typeof meta>;

const CHIEF = requireFixture(STORY_AGENTS[0], "Chief agent");
const RESEARCH = requireFixture(STORY_AGENTS[1], "Research agent");
const SALES = requireFixture(STORY_AGENTS[2], "Sales agent");

function extraAgent(id: string, name: string, hue: AgentProfile["avatarHue"]): AgentProfile {
  return { ...RESEARCH, id, name, title: name, avatarSeed: id, avatarHue: hue, threadId: `thread-${id}` };
}

const AGENTS: AgentProfile[] = [
  CHIEF,
  RESEARCH,
  SALES,
  extraAgent("support", "Support Desk", 30),
  extraAgent("finance", "Finance", 150),
  extraAgent("design", "Design Review", 320),
];

interface Work {
  agentId: string;
  request: string;
  status: QueueDeliveryStatus;
  result?: string;
  thread?: { taskId: string; title: string };
}

function markerStatus(status: QueueDeliveryStatus) {
  return status === "starting" || status === "running" ? "in-progress" : status;
}

const PRICES: Work = {
  agentId: RESEARCH.id,
  request: "Compare the prices of Northwind, Contoso, and Fabrikam for a team of ten.",
  status: "running",
  thread: { taskId: "prices", title: "Compare competitor prices" },
};
const RENEWALS: Work = {
  agentId: SALES.id,
  request: "List the customers whose contract ends in January.",
  status: "completed",
  result: "Result: Four contracts end in January. Northwind Freight is the largest.\nEvidence: CRM export.",
};
const INVOICES: Work = {
  agentId: "finance",
  request: "Check which December invoices are not paid.",
  status: "queued",
};
const ANSWERS: Work = {
  agentId: "support",
  request: "Collect the three most common pricing questions from support.",
  status: "running",
};

const PRICES_THREAD: AgentTask = {
  id: "prices",
  agentId: RESEARCH.id,
  threadId: "thread-prices",
  origin: "agent",
  title: "Compare competitor prices",
  state: "running",
  outcome: null,
  hold: null,
  activeTurnId: "turn-prices",
  progress: "Reading the Contoso price page",
  error: null,
  queuedMessages: [],
  createdAt: "2026-08-19T09:01:00.000Z",
  updatedAt: "2026-08-19T09:02:00.000Z",
  closedAt: null,
};

function requestMessage(work: Work, index: number): AgentMessage {
  const id = `request-${index}-${work.agentId}`;
  const timestamp = "2026-08-19T09:01:00.000Z";
  return {
    id,
    author: "agent",
    body: work.request,
    time: "09:01",
    createdAt: timestamp,
    turnId: "turn-chief",
    kind: "exchange",
    exchange: {
      direction: "outgoing",
      messageId: id,
      senderAgentId: CHIEF.id,
      recipientAgentIds: [work.agentId],
      replyToMessageId: null,
      deliveries: [
        { id: `delivery-${id}`, recipientAgentId: work.agentId, status: work.status, position: null, error: null },
      ],
      ...(work.thread ? { recipientThread: work.thread } : {}),
    },
    actionMarker: {
      kind: "agent-message",
      direction: "outgoing",
      sourceAgentId: CHIEF.id,
      targetDeliveries: [{ agentId: work.agentId, status: work.status }],
      status: markerStatus(work.status),
      timestamp,
      messageId: id,
      replyToMessageId: null,
      expectsReply: true,
      ...(work.thread ? { recipientThread: work.thread } : {}),
    },
  };
}

function replyMessages(work: Work, index: number): AgentMessage[] {
  if (work.result === undefined) return [];
  const id = `reply-${index}-${work.agentId}`;
  const replyToMessageId = `request-${index}-${work.agentId}`;
  const timestamp = "2026-08-19T09:04:00.000Z";
  return [
    {
      id,
      author: "agent",
      body: work.result,
      time: "09:04",
      createdAt: timestamp,
      kind: "exchange",
      exchange: {
        direction: "incoming",
        messageId: id,
        senderAgentId: work.agentId,
        recipientAgentIds: [CHIEF.id],
        replyToMessageId,
        deliveries: [],
      },
      actionMarker: {
        kind: "agent-message",
        direction: "incoming",
        sourceAgentId: work.agentId,
        targetDeliveries: [{ agentId: CHIEF.id, status: "completed" }],
        status: "completed",
        timestamp,
        messageId: id,
        replyToMessageId,
        expectsReply: false,
      },
    },
  ];
}

function textMessage(id: string, author: AgentMessage["author"], body: string, time: string): AgentMessage {
  return { id, author, body, time, createdAt: `2026-08-19T${time}:00.000Z`, kind: "text" };
}

const LATER_MESSAGES = Array.from({ length: 12 }, (_, index) =>
  textMessage(
    `later-${index}`,
    index % 2 === 0 ? "you" : "agent",
    index % 2 === 0
      ? "While they work, what else must be ready for the pricing meeting?"
      : "The slides need the new plan names and one customer quote. I have the plan names. The quote must come from a customer who agreed to it in writing.",
    `09:${String(10 + index)}`,
  ),
);

type ConversationOptions = Parameters<typeof StoryConversation>[0];

function TasksConversation(
  props: Pick<ConversationOptions, "agentWaits" | "teammateThreads"> & {
    work: readonly Work[];
    later?: readonly AgentMessage[];
  },
) {
  const messages = [
    textMessage("ask", "you", "Prepare the pricing meeting. Share the work with the team.", "09:00"),
    textMessage(
      "plan",
      "agent",
      "I gave each part to the agent who knows it best. I will put the answers together.",
      "09:01",
    ),
    ...props.work.map(requestMessage),
    ...props.work.flatMap(replyMessages),
    ...(props.later ?? []),
  ];
  return (
    <StoryConversation
      agents={AGENTS}
      messages={messages}
      agentWaits={props.agentWaits}
      teammateThreads={props.teammateThreads}
    />
  );
}

const WORKING_THREADS: ConversationOptions["teammateThreads"] = {
  task: (_agentId, taskId) => (taskId === PRICES_THREAD.id ? PRICES_THREAD : undefined),
  waitsFor: () => undefined,
  threads: () => undefined,
  loaded: () => true,
  hold: () => () => undefined,
};

export const InProgress: Story = {
  render: () => <TasksConversation work={[PRICES, RENEWALS, INVOICES]} teammateThreads={WORKING_THREADS} />,
};

export const NeedsYou: Story = {
  render: () => (
    <TasksConversation
      work={[PRICES, RENEWALS, ANSWERS]}
      teammateThreads={WORKING_THREADS}
      agentWaits={{ support: { kind: "waiting", reason: "question", detail: "Which product line do you want?" } }}
    />
  ),
};

export const Finished: Story = {
  render: () => (
    <TasksConversation
      work={[
        { ...PRICES, status: "completed", result: "Result: Contoso is the cheapest at $18 for each person." },
        RENEWALS,
      ]}
    />
  ),
};

export const Stopped: Story = {
  render: () => (
    <TasksConversation work={[RENEWALS, { ...INVOICES, status: "failed" }, { ...ANSWERS, status: "interrupted" }]} />
  ),
};

export const AboveTheView: Story = {
  render: () => (
    <TasksConversation work={[PRICES, RENEWALS, INVOICES]} teammateThreads={WORKING_THREADS} later={LATER_MESSAGES} />
  ),
};
