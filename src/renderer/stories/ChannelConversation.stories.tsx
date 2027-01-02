import {
  type AgentPromptQuestion,
  CHANNEL_ASSIGNMENT_LIMIT,
  CHANNEL_ASSIGNMENT_LIMIT_ERROR,
} from "@openbot/contracts/ipc";
import type { AgentMessage, AgentProfile } from "@openbot/ui/data";
import { createSignal, onCleanup } from "solid-js";
import type { Meta, StoryObj } from "storybook-solidjs-vite";
import {
  type ChannelStoryPart,
  type ChannelStoryProps,
  channelStoryAgentMessage,
  channelStoryMemberMessage,
  CHANNEL_STORY_CHIEF as chief,
  CHANNEL_STORY_MESSAGES as messages,
  CHANNEL_STORY_RESEARCH as research,
  StoryChannelConversation,
  CHANNEL_STORY_SALES as sales,
} from "./channel-story-support";
import { MANY_AGENTS } from "./marketplace-story-support";

const meta = {
  title: "Conversation/Channel",
  component: StoryChannelConversation,
  parameters: { layout: "fullscreen", a11y: { test: "error" } },
} satisfies Meta<typeof StoryChannelConversation>;

export default meta;
type Story = StoryObj<typeof meta>;

export const SeveralAuthors: Story = {
  args: {
    activeTurnId: "story-run",
    workers: [
      { id: chief.id, name: chief.name, agent: chief },
      { id: research.id, name: research.name, agent: research },
    ],
  },
};

export const OneWorker: Story = {
  args: {
    messages: messages.slice(0, 4),
    activeTurnId: "story-run",
    workers: [{ id: sales.id, name: sales.name, agent: sales }],
  },
};

export const AuthorLayout: Story = {
  args: {
    messages: [
      channelStoryAgentMessage(
        "wrapped",
        research.id,
        "I checked the project notes and the source material.\n\nThe next step is to confirm the owners and share the final plan with the team.",
        "13:06",
      ),
      channelStoryAgentMessage("former-member", "agent-removed", "My notes are ready for review.", "13:07"),
    ],
  },
};

export const PlanCard: Story = {
  args: {
    activeTurnId: "turn-channel-plan",
    workers: [{ id: chief.id, name: chief.name, agent: chief }],
    messages: [
      ...messages.slice(0, 3),
      {
        id: "turn-channel-plan:plan",
        author: "agent",
        senderAgentId: chief.id,
        body: "",
        time: "13:10",
        turnId: "turn-channel-plan",
        itemType: "plan",
        status: "streaming",
        streaming: true,
        kind: "plan",
        plan: {
          explanation: null,
          stopped: false,
          steps: [
            { id: "0", text: "Read the sales sheet", status: "completed" },
            {
              id: "1",
              text: "Ask Research for the regional split",
              activeText: "Asking Research for the regional split",
              status: "inProgress",
            },
            { id: "2", text: "Write the launch post", status: "pending" },
          ],
        },
      },
    ],
  },
};

const stoppedTask = (agentId: string, long = false) => ({
  id: `stopped-${agentId}`,
  ownerAgentId: agentId,
  instruction:
    agentId === sales.id
      ? "Check the sources in the notes and mark each claim that has no source"
      : agentId === research.id
        ? "Compare the three pricing pages and list what each one leaves out"
        : "Draft the pricing section for the launch post",
  ...(long
    ? {
        error: CHANNEL_ASSIGNMENT_LIMIT_ERROR,
        assignmentCount: CHANNEL_ASSIGNMENT_LIMIT,
      }
    : { error: "The agent could not complete this task." }),
});

const longHistory = (length: number): AgentMessage[] =>
  Array.from({ length }, (_, index) => {
    const createdAt = new Date(2026, 7, 28 + Math.floor(index / 24), 9, (index % 24) * 2);
    const time = `${String(createdAt.getHours()).padStart(2, "0")}:${String(createdAt.getMinutes()).padStart(2, "0")}`;
    const message =
      index % 3 === 0
        ? channelStoryMemberMessage(`long-${index + 1}`, `Can you check step ${index + 1} of the launch plan?`, time)
        : channelStoryAgentMessage(
            `long-${index + 1}`,
            [chief, sales, research][index % 3]?.id ?? chief.id,
            `I checked step ${index + 1}. The owner, the date and the open risk are in the plan now.`,
            time,
          );
    return { ...message, createdAt: createdAt.toISOString() };
  });

const routineRunAt = new Date(2026, 7, 28, 9, 30).toISOString();

const routineRun: AgentMessage = {
  id: "routine-run",
  author: "agent",
  body: "Check the launch plan and list each open risk.",
  time: "09:30",
  createdAt: routineRunAt,
  kind: "text",
  actionMarker: {
    kind: "routine-run",
    sourceAgentId: chief.id,
    routineId: "routine-launch",
    runId: "routine-run",
    routineName: "Launch plan check",
    status: "needs-attention",
    timestamp: routineRunAt,
  },
};

const secondRoutineRun: AgentMessage = {
  ...routineRun,
  id: "routine-run-2",
  actionMarker: {
    kind: "routine-run",
    sourceAgentId: chief.id,
    routineId: "routine-costs",
    runId: "routine-run-2",
    routineName: "Cost check",
    status: "needs-attention",
    timestamp: routineRunAt,
  },
};

export const StoppedTask: Story = {
  args: { messages: longHistory(40), stopped: [stoppedTask(chief.id)] },
};

export const StoppedAndRetrying: Story = {
  args: { messages: longHistory(40), stopped: [stoppedTask(chief.id)], scheduled: true },
};

export const ScheduledRetries: Story = {
  args: { messages: longHistory(40), stopped: [stoppedTask(chief.id), stoppedTask(sales.id)], scheduled: true },
};

export const StoppedTasks: Story = {
  args: {
    messages: longHistory(40),
    stopped: [stoppedTask(chief.id, true), stoppedTask(sales.id, true), stoppedTask(research.id, true)],
  },
};

export const ManyStoppedTasks: Story = {
  args: {
    messages: longHistory(40),
    stopped: Array.from({ length: 800 }, (_, index) => {
      const agent = [chief, sales, research][index % 3] ?? chief;
      return {
        ...stoppedTask(agent.id),
        id: `stopped-${index + 1}`,
        instruction: `Check part ${index + 1} of the launch plan and list each open risk`,
      };
    }),
  },
};

export const StoppedTasksOfOlderRequests: Story = {
  args: {
    messages: longHistory(40),
    stopped: [chief, sales, research].map((agent) => ({
      ...stoppedTask(agent.id),
      requestMessageId: `older-${agent.id}`,
    })),
  },
};

export const StoppedTasksOfRoutine: Story = {
  args: {
    messages: [...longHistory(10), routineRun, secondRoutineRun],
    stopped: [
      { ...stoppedTask(chief.id), requestMessageId: routineRun.id },
      { ...stoppedTask(sales.id), requestMessageId: routineRun.id },
      { ...stoppedTask(chief.id), id: "stopped-second-run", requestMessageId: secondRoutineRun.id },
    ],
  },
};

const taskRequest: AgentMessage[] = [
  channelStoryMemberMessage("work-1", "How far is the launch post?", "09:12"),
  channelStoryAgentMessage(
    "work-2",
    chief.id,
    "The draft is ready. The prices and the release notes are not checked yet.",
    "09:13",
  ),
  channelStoryMemberMessage("work-3", "Check them, and compare our plans with the other apps.", "09:14"),
  channelStoryAgentMessage(
    "work-reply",
    chief.id,
    "I split this into tasks. I check the prices, the others do the rest.",
    "09:14",
  ),
];

const laterTalk: AgentMessage[] = [
  ["When do we publish the post?", "On Thursday morning. I publish it after the tasks are done."],
  ["Who writes the email to customers?", "Sales Outbound writes it. It uses the same prices as the post."],
  ["Do we have pictures for it?", "We have four. One of them shows the old sidebar, so I make a new one."],
  ["Can we add one customer story?", "Yes. The story from the design studio fits best."],
  ["What about the social posts?", "I write three short posts from the final text. You can read them first."],
  ["Good. Tell me when the tasks are done.", "I will. I write here when all of them are done."],
].flatMap(([question = "", answer = ""], index) => [
  channelStoryMemberMessage(`work-later-${index}`, question, `09:${20 + index * 2}`),
  channelStoryAgentMessage(`work-later-reply-${index}`, chief.id, answer, `09:${21 + index * 2}`),
]);

const pricingPart: ChannelStoryPart = {
  id: "part-pricing",
  agentId: chief.id,
  title: "Check pricing copy",
  state: "running",
  says: "Reading the pricing page",
};
const plansPart: ChannelStoryPart = {
  id: "part-plans",
  agentId: sales.id,
  title: "Compare competitor plans",
  state: "running",
  says: "Reading the price page of the third app",
  question: { text: "Do I compare the yearly prices too?" },
};
const notesPart: ChannelStoryPart = {
  id: "part-notes",
  agentId: research.id,
  title: "Verify release notes and mark each claim that has no source",
  state: "failed",
  error: "The release page did not load",
};

const finishedParts: ChannelStoryPart[] = [
  { ...pricingPart, state: "completed", says: "Two prices on the page are old. I listed the correct ones." },
  {
    ...plansPart,
    state: "completed",
    says: "The table with the prices is in the sheet.",
    question: { text: "Do I compare the yearly prices too?", answer: "Yes. Show the monthly and the yearly price." },
  },
  {
    id: notesPart.id,
    agentId: notesPart.agentId,
    title: notesPart.title,
    state: "completed",
    says: "The draft has 12 entries. All of them have a source now.",
  },
];

const chiefQuestion: AgentPromptQuestion[] = [
  {
    id: "plans",
    header: "Plans",
    question: "Two of the five apps show prices only after sign-up. May Sales make accounts there?",
    isSecret: false,
    options: [
      { label: "Make the accounts", description: "Use the company email address." },
      { label: "Leave these apps out", description: "Compare the three apps with public prices." },
    ],
  },
];

const askingParts = finishedParts.map(
  (part): ChannelStoryPart =>
    part.id === plansPart.id
      ? { ...plansPart, question: { text: "Two apps show prices only after sign-up. Do I make accounts?" } }
      : part,
);

const largeTeam: readonly AgentProfile[] = [MANY_AGENTS, MANY_AGENTS]
  .flatMap((agents, round) =>
    agents.map((agent) => ({
      ...agent,
      time: "",
      ...(round ? { id: `${agent.id}-${round}`, name: `${agent.name} EU` } : {}),
    })),
  )
  .slice(0, 100);
const pages = ["Pricing", "Security", "Integrations", "Mobile", "Voice", "Channels", "Routines", "Vault"];
const jobs = ["Check the links on", "Compare the prices on", "Find old pictures on", "Shorten the text on"];

const manyParts = Array.from({ length: 800 }, (_, index): ChannelStoryPart => {
  const part = {
    id: `part-${index + 1}`,
    agentId: largeTeam[index % largeTeam.length]?.id ?? chief.id,
    title: `${jobs[index % jobs.length]} the ${pages[Math.floor(index / 4) % pages.length]} page, part ${Math.floor(index / 32) + 1}`,
  };
  if (index < 120) return { ...part, state: "completed", says: "Done. I listed each change in the sheet." };
  if (index >= 125) return { ...part, state: "queued" };
  return {
    ...part,
    state: "running",
    says: "Reading the page",
    ...(index === 121 ? { question: { text: "Do I change the page or only list the faults?" } } : {}),
  };
});

const manyTasks: ChannelStoryProps = {
  messages: taskRequest,
  work: { replyId: "work-reply", parts: manyParts },
  agents: [chief, sales, research, ...largeTeam],
};

export const TasksInProgress: Story = {
  args: { messages: taskRequest, work: { replyId: "work-reply", parts: [pricingPart, plansPart, notesPart] } },
};

export const TaskNeedsYou: Story = {
  args: { messages: taskRequest, work: { replyId: "work-reply", parts: askingParts }, prompt: chiefQuestion },
};

export const TasksFinished: Story = {
  args: { messages: taskRequest, work: { replyId: "work-reply", parts: finishedParts } },
};

export const ManyTasks: Story = { args: manyTasks };

export const ManyTasksAboveView: Story = { args: { ...manyTasks, messages: [...taskRequest, ...laterTalk] } };

export const TaskNeedsYouAboveView: Story = {
  args: {
    messages: [...taskRequest, ...laterTalk],
    work: { replyId: "work-reply", parts: askingParts },
    prompt: chiefQuestion,
  },
};

export const LongHistory: Story = {
  args: { messages: longHistory(120) },
};

const streamSentence = "I am still checking the launch plan and adding each finding to this reply. ";

function StreamingWhileReadingHistoryChannel(props: { args: ChannelStoryProps; history: AgentMessage[] }) {
  const [tick, setTick] = createSignal(0);
  const reply = channelStoryAgentMessage("reading-history-reply", chief.id, "", "13:10", true);
  Object.defineProperty(reply, "body", {
    configurable: true,
    enumerable: true,
    get: () => streamSentence.repeat(tick() + 1),
  });
  const interval = window.setInterval(() => setTick((current) => current + 1), 150);
  onCleanup(() => window.clearInterval(interval));
  return (
    <StoryChannelConversation
      {...props.args}
      activeTurnId="reading-history-turn"
      workers={[{ id: chief.id, name: chief.name, agent: chief }]}
      messages={[...props.history, reply]}
    />
  );
}

function ReplyBurstChannel(props: { args: ChannelStoryProps; history: AgentMessage[] }) {
  const [count, setCount] = createSignal(1);
  const replies = () =>
    Array.from({ length: count() }, (_, index) =>
      channelStoryAgentMessage(
        `reply-burst-${index + 1}`,
        [chief, sales, research][index % 3]?.id ?? chief.id,
        `Update ${index + 1}: I finished one more step of the launch plan and noted its owner and date.`,
        "13:10",
        index === count() - 1,
      ),
    );
  const interval = window.setInterval(() => setCount((current) => current + 1), 400);
  onCleanup(() => window.clearInterval(interval));
  return (
    <StoryChannelConversation
      {...props.args}
      activeTurnId="reply-burst-turn"
      messages={[...props.history, ...replies()]}
    />
  );
}

const shortReadingHistory = longHistory(40);
const longReadingHistory = longHistory(120);

export const StreamingWhileReadingHistory: Story = {
  render: (args) => <StreamingWhileReadingHistoryChannel args={args} history={shortReadingHistory} />,
};

export const StreamingWhileReadingLongHistory: Story = {
  render: (args) => <StreamingWhileReadingHistoryChannel args={args} history={longReadingHistory} />,
};

export const ReplyBurstWhileReadingHistory: Story = {
  render: (args) => <ReplyBurstChannel args={args} history={shortReadingHistory} />,
};

export const ReplyBurstWhileReadingLongHistory: Story = {
  render: (args) => <ReplyBurstChannel args={args} history={longReadingHistory} />,
};

export const UnreadReplies: Story = {
  args: { messages: longHistory(40), unreadCount: 4, firstUnreadMessageId: "long-35" },
};

export const UnreadRepliesInLongHistory: Story = {
  args: { messages: longHistory(120), unreadCount: 4, firstUnreadMessageId: "long-117" },
};

export const Archived: Story = {
  args: { archived: true },
};

export const Empty: Story = {
  args: { messages: [] },
};

const waitingAgents = MANY_AGENTS.slice(3, 9);
const busyAgents = waitingAgents.slice(0, 2);
const queuedAgents = waitingAgents.slice(2);

export const ManyWaitsOnMessage: Story = {
  args: {
    messages: [
      ...messages.slice(0, 2),
      channelStoryMemberMessage("waits", "@everyone read the launch notes and list anything we missed.", "13:10"),
    ],
    activeTurnId: "story-run",
    workers: busyAgents.map((agent) => ({ id: agent.id, name: agent.name, agent })),
    messageWaits: {
      messageId: "waits",
      agents: waitingAgents,
      working: busyAgents.map((agent) => agent.name),
      waits: [
        ...busyAgents.map((agent) => ({
          taskId: `task-${agent.id}`,
          agentId: agent.id,
          name: agent.name,
          sentence: `Waiting - ${agent.name} finishes another task first`,
          reason: "Finishes another task first",
          reassignTo: waitingAgents.filter((other) => other.id !== agent.id),
        })),
        ...queuedAgents.map((agent) => ({
          taskId: `task-${agent.id}`,
          agentId: agent.id,
          name: agent.name,
          sentence: `Waiting - ${agent.name} starts when a place is free`,
          reason: "Starts when a place is free",
          reassignTo: [],
        })),
      ],
    },
  },
};
