import { withCurrentAgentNames } from "@openbot/contracts/chat-tag-references";
import { markdownPreviewSource, markdownPreviewText } from "@openbot/contracts/markdown-preview-text";
import { Button } from "@openbot/ui";
import { type Component, createMemo, Show } from "solid-js";
import type { AgentMessage, ComposerAgent } from "../../data";
import { useText } from "../../text";
import type { SidebarAgentWait } from "../sidebar/sidebar-agent-states";
import { sidebarAgentStateLabel } from "../sidebar/sidebar-filtering";
import {
  createTaskCardViews,
  currentTaskRow,
  sortTaskRows,
  TASK_ROW_ORDER,
  type TaskBarProps,
  TaskCard,
  TaskCardBar,
  type TaskRowState,
  type TaskRowView,
} from "./TaskCard";

export type AgentTaskState =
  | "asked"
  | "working"
  | "asking"
  | "unanswered"
  | "replied"
  | "failed"
  | "interrupted"
  | "stopped";

export interface AgentTaskRow {
  id: string;
  agentId: string | null;
  workerIds?: readonly string[];
  channel?: { id: string; name: string };
  thread?: { taskId: string; title: string };
  state: AgentTaskState;
  request?: string;
  result?: string;
  progress?: string;
  replyDeliveryId?: string;
  wait?: SidebarAgentWait;
  awaitsUser?: boolean;
}

export interface AgentTaskCardData {
  id: string;
  anchorId: string;
  rows: readonly AgentTaskRow[];
}

export interface AgentTaskCardsInput {
  cards: () => readonly AgentTaskCardData[];
  agents: () => readonly ComposerAgent[];
  onOpen: (row: AgentTaskRow) => (() => void) | undefined;
  selected: (row: AgentTaskRow) => boolean;
  onSteer: () => ((deliveryId: string) => void) | undefined;
}

export interface AgentTaskCards {
  MessageTasks: Component<{ messageId: string }>;
  TaskBar: Component<TaskBarProps>;
  cardIds: () => ReadonlySet<string>;
  barCardIds: () => readonly string[];
}

export interface ChatAgentTasks extends AgentTaskCards {
  rowCardIds: (row: AgentMessage | undefined) => readonly string[];
}

const PREVIEW_LIMIT = 160;

const ROW_STATE = {
  asked: "queued",
  working: "running",
  asking: "asking",
  unanswered: "asking",
  replied: "completed",
  failed: "stopped",
  interrupted: "stopped",
  stopped: "stopped",
} as const satisfies Record<AgentTaskState, TaskRowState>;

const STATE_LABEL = {
  asked: "chat.waits.state.waiting",
  working: "chat.taskList.state.active",
  asking: "chat.waits.state.waiting",
  unanswered: "chat.waits.state.waiting",
  replied: "chat.taskList.state.done",
  failed: "chat.awaiting.state.failed",
  interrupted: "chat.awaiting.state.interrupted",
  stopped: "chat.awaiting.state.stopped",
} as const satisfies Record<AgentTaskState, string>;

function rowState(row: AgentTaskRow): TaskRowState {
  if (row.wait) return row.wait.kind === "waiting" ? "blocked" : "queued";
  return ROW_STATE[row.state];
}

function isActive(row: AgentTaskRow): boolean {
  return row.state === "asked" || row.state === "working" || row.state === "asking";
}

function replyResult(text: string): string {
  const result = /^\s*Result:[ \t]*(.*?)(?=^\s*Evidence:|(?![\s\S]))/imsu.exec(text)?.[1]?.trim();
  return result || text;
}

export function createAgentTaskCards(input: AgentTaskCardsInput): AgentTaskCards {
  const { t, format, sourceText } = useText();
  const views = createTaskCardViews();
  const byAnchor = createMemo(() => new Map(input.cards().map((card) => [card.anchorId, card])));
  const cardIds = createMemo((): ReadonlySet<string> => new Set(byAnchor().keys()), {
    equals: (left, right) => left.size === right.size && [...left].every((id) => right.has(id)),
  });
  const barCardIds = createMemo(
    () => {
      const rank = (card: AgentTaskCardData) => {
        if (!card.rows.some(isActive)) return 2;
        return card.rows.some((row) => rowState(row) === "blocked") ? 0 : 1;
      };
      return input
        .cards()
        .filter((card) => card.rows.some((row) => isActive(row) || row.awaitsUser))
        .reverse()
        .sort((left, right) => rank(left) - rank(right))
        .map((card) => card.anchorId);
    },
    { equals: (left, right) => left.length === right.length && left.every((id, index) => id === right[index]) },
  );
  const agentById = createMemo(() => new Map(input.agents().map((agent) => [agent.id, agent])));
  const findAgent = (agentId: string) => agentById().get(agentId);
  const name = (agentId: string | null) => (agentId && findAgent(agentId)?.name) || t("chat.activity.agentFallback");
  const preview = (text: string | undefined) => {
    if (!text) return "";
    const current = withCurrentAgentNames(text, (agentId) => findAgent(agentId)?.name);
    return markdownPreviewText(markdownPreviewSource(current)).slice(0, PREVIEW_LIMIT);
  };
  const label = (row: AgentTaskRow) =>
    row.wait ? sidebarAgentStateLabel(row.wait, t, format, sourceText) : t(STATE_LABEL[row.state]);
  const rowLine = (row: AgentTaskRow): string => {
    if (row.wait) return label(row);
    if (row.channel && row.workerIds?.length) return row.workerIds.map(name).join(", ");
    if (row.state === "working") return preview(row.progress) || label(row);
    if (row.state === "replied" || ROW_STATE[row.state] === "asking")
      return preview(row.result && replyResult(row.result)) || label(row);
    return label(row);
  };
  const describe = (row: AgentTaskRow): TaskRowView => ({
    title: row.channel?.name ?? row.thread?.title ?? (preview(row.request) || name(row.agentId)),
    line: rowLine(row),
    owner: row.channel && !row.agentId ? row.channel.name : name(row.agentId),
    agentId: row.agentId,
    channel: row.channel !== undefined,
    state: rowState(row),
    label: label(row),
    attention: row.wait?.kind === "waiting",
  });
  const summary = (card: AgentTaskCardData) => {
    const count = card.rows.length;
    const finished = card.rows.filter((row) => row.state === "replied").length;
    const title =
      finished === count
        ? t("channel.tasks.finished", { count })
        : card.rows.some(isActive)
          ? t("channel.tasks.running", { count })
          : card.rows.some((row) => row.state === "unanswered")
            ? t(STATE_LABEL.unanswered)
            : t("channel.stoppedTask.count", { count: count - finished });
    return {
      title,
      agentIds: card.rows.flatMap((row): readonly (string | null)[] => row.workerIds ?? [row.agentId]),
      agent: findAgent,
      finished,
      total: count,
    };
  };

  function SteerAction(props: { card: AgentTaskCardData }) {
    const steer = () => {
      const onSteer = input.onSteer();
      const deliveryId = props.card.rows.find((row) => !isActive(row) && row.replyDeliveryId)?.replyDeliveryId;
      return onSteer && deliveryId ? () => onSteer(deliveryId) : undefined;
    };
    return (
      <Show when={steer()}>
        {(run) => (
          <div class="task-card-actions">
            <Button size="xs" variant="secondary" onClick={() => run()()}>
              {t("queue.item.steer")}
            </Button>
          </div>
        )}
      </Show>
    );
  }

  function MessageCard(props: { card: AgentTaskCardData }) {
    const rows = createMemo(() => sortTaskRows(props.card.rows, (row) => TASK_ROW_ORDER[rowState(row)]));
    return (
      <TaskCard
        {...summary(props.card)}
        id={props.card.id}
        anchorId={props.card.anchorId}
        startsOpen={props.card.rows.some((row) => isActive(row) || row.state === "unanswered")}
        views={views}
        rows={rows()}
        describe={describe}
        selected={input.selected}
        onOpen={input.onOpen}
      >
        <SteerAction card={props.card} />
      </TaskCard>
    );
  }

  function MessageTasks(props: { messageId: string }) {
    return <Show when={byAnchor().get(props.messageId)}>{(card) => <MessageCard card={card()} />}</Show>;
  }

  function TaskBar(props: TaskBarProps) {
    const card = createMemo((previous: AgentTaskCardData | undefined) => byAnchor().get(props.messageId) ?? previous);
    const current = createMemo(() => {
      const row = currentTaskRow(card()?.rows ?? [], rowState);
      return row && describe(row);
    });
    return (
      <Show when={card()}>
        {(shown) => <TaskCardBar {...summary(shown())} current={current()} onReveal={() => props.onReveal()} />}
      </Show>
    );
  }

  return { MessageTasks, TaskBar, cardIds, barCardIds };
}
