import {
  CHANNEL_OWNER_PAUSE_KEYS,
  type ChannelMessage,
  type ChannelTask,
  channelStopsForOwner,
  isChannelQuestionTask,
  isChannelReplyTask,
  withoutReplacedChannelTasks,
} from "@openbot/contracts/ipc";
import { sourceText } from "@openbot/i18n/source-english";
import type { TaskRowState } from "../conversation/TaskCard";

export interface ChannelTaskRow {
  id: string;
  task: ChannelTask;
  state: TaskRowState;
  needsUser: boolean;
  delegated: boolean;
  helperId: string | null;
}

export interface ChannelTaskCardData {
  id: string;
  anchorId: string | null;
  rows: readonly ChannelTaskRow[];
  total: number;
  finished: number;
  active: boolean;
  stopped: readonly ChannelTask[];
  retrying: readonly ChannelTask[];
}

export interface ChannelTaskCardsSource {
  tasks: readonly ChannelTask[];
  messages: readonly ChannelMessage[];
  drawn: (entry: ChannelMessage) => boolean;
  archived: boolean;
  retrySupported: boolean;
  askingAgentIds: ReadonlySet<string>;
}

export interface ChannelTaskCardsData {
  byAnchor: ReadonlyMap<string, ChannelTaskCardData>;
  others: ChannelTaskCardData | null;
  rows: ReadonlyMap<string, ChannelTaskRow>;
  shownTaskIds: ReadonlySet<string>;
}

export interface ChannelTaskTalk {
  last: ReadonlyMap<string, ChannelMessage>;
  requests: ReadonlyMap<string, ChannelMessage>;
  questions: ReadonlyMap<string, readonly ChannelTask[]>;
}

const OWNER_PAUSES: ReadonlySet<string> = new Set(CHANNEL_OWNER_PAUSE_KEYS.map((key) => sourceText(key)));

function isActive(task: ChannelTask | undefined): boolean {
  return task?.state === "queued" || task?.state === "running" || task?.state === "waiting";
}

function isStopped(task: ChannelTask): boolean {
  return task.state === "paused" || task.state === "failed";
}

function questionsByAsker(tasks: readonly ChannelTask[]): Map<string, ChannelTask[]> {
  const found = new Map<string, ChannelTask[]>();
  for (const task of tasks) {
    if (task.parentTaskId === null || !isChannelQuestionTask(task)) continue;
    const known = found.get(task.parentTaskId);
    if (known) known.push(task);
    else found.set(task.parentTaskId, [task]);
  }
  return found;
}

export function channelTaskTalk(source: Pick<ChannelTaskCardsSource, "tasks" | "messages">): ChannelTaskTalk {
  const last = new Map<string, ChannelMessage>();
  const requests = new Map<string, ChannelMessage>();
  for (const entry of source.messages) {
    requests.set(entry.id, entry);
    if (entry.taskId && entry.author.kind === "agent" && !entry.superseded && entry.message.text.trim())
      last.set(entry.taskId, entry);
  }
  return { last, requests, questions: questionsByAsker(source.tasks) };
}

export function buildTaskCards(source: ChannelTaskCardsSource): ChannelTaskCardsData {
  const byId = new Map(source.tasks.map((task) => [task.id, task]));
  const questions = questionsByAsker(source.tasks);
  const handled = channelStopsForOwner(source.tasks, OWNER_PAUSES);
  const asksUser = (task: ChannelTask | undefined) =>
    task?.state === "running" && task.ownerAgentId !== null && source.askingAgentIds.has(task.ownerAgentId);

  const parentOf = (task: ChannelTask) => (task.parentTaskId ? byId.get(task.parentTaskId) : undefined);
  const openOwnerOf = (task: ChannelTask) => {
    let owner = parentOf(task);
    while (owner && isStopped(owner)) owner = parentOf(owner);
    return owner;
  };

  const rowOf = (task: ChannelTask): ChannelTaskRow | null => {
    const isReply = isChannelReplyTask(task);
    const delegated = task.parentTaskId !== null && !isReply;
    const row = (state: TaskRowState, helperId: string | null = null, needsUser = false): ChannelTaskRow => ({
      id: task.id,
      task,
      state,
      needsUser,
      delegated,
      helperId,
    });
    if (task.state === "cancelled") return null;
    if (isStopped(task)) {
      if (!delegated && (source.archived || !task.error)) return null;
      if (isReply && handled.has(task.id)) return null;
      if (!source.archived && !handled.has(task.id)) return row("stopped", null, true);
      if (source.archived) return row("stopped");
      const lead = openOwnerOf(task);
      return row(asksUser(lead) ? "blocked" : "stopped", lead?.ownerAgentId ?? null);
    }
    const isRetrying = task.state === "waiting" && task.retry?.at != null && !source.archived;
    if (isRetrying && (delegated || source.retrySupported)) return row("retrying");
    if (!delegated) return null;
    if (task.state === "completed") return row("completed");
    if (task.state === "queued") return row("queued");
    const question = questions.get(task.id)?.findLast(isActive);
    if (question) return row(asksUser(question) ? "blocked" : "asking", question.ownerAgentId);
    return asksUser(task) ? row("blocked", task.ownerAgentId) : row("running");
  };

  const byRoot = new Map<string, ChannelTaskRow[]>();
  const rows = new Map<string, ChannelTaskRow>();
  for (const task of withoutReplacedChannelTasks(source.tasks)) {
    const row = rowOf(task);
    if (!row) continue;
    rows.set(row.id, row);
    const known = byRoot.get(task.rootTaskId);
    if (known) known.push(row);
    else byRoot.set(task.rootTaskId, [row]);
  }

  const drawn = new Set<string>();
  const leadMessage = new Map<string, ChannelMessage>();
  const partStarted = new Set<string>();
  for (const entry of source.messages) {
    const isDrawn = source.drawn(entry);
    if (isDrawn) drawn.add(entry.id);
    const task = entry.taskId ? byId.get(entry.taskId) : undefined;
    if (!task || entry.author.kind !== "agent") continue;
    if (task.parentTaskId !== null) partStarted.add(task.rootTaskId);
    else if (isDrawn && !entry.superseded && !partStarted.has(task.id) && !leadMessage.has(task.id))
      leadMessage.set(task.id, entry);
  }

  const groups = new Map<string, { id: string; rows: ChannelTaskRow[] }>();
  const unplaced: ChannelTaskRow[] = [];
  for (const [rootId, rootRows] of byRoot) {
    const requestId = (byId.get(rootId) ?? rootRows[0]?.task)?.requestMessageId;
    const lead = rootRows.some((row) => row.delegated) ? leadMessage.get(rootId)?.id : undefined;
    const anchorId = lead ?? (requestId && drawn.has(requestId) ? requestId : null);
    if (!anchorId) {
      unplaced.push(...rootRows.filter((row) => row.needsUser || (row.state === "retrying" && source.retrySupported)));
      continue;
    }
    const known = groups.get(anchorId);
    if (known) known.rows.push(...rootRows);
    else groups.set(anchorId, { id: rootId, rows: [...rootRows] });
  }

  const card = (id: string, anchorId: string | null, cardRows: readonly ChannelTaskRow[]): ChannelTaskCardData => {
    const needed = cardRows.filter((row) => row.needsUser);
    const stoppedRoots = new Set(needed.flatMap((row) => (row.id === row.task.rootTaskId ? [row.id] : [])));
    const parts = cardRows.filter((row) => row.delegated);
    return {
      id,
      anchorId,
      rows: cardRows,
      total: parts.length ? cardRows.length : 0,
      finished: parts.filter((row) => row.state === "completed").length,
      active: cardRows.some(
        (row) =>
          !row.needsUser &&
          row.state !== "completed" &&
          row.state !== "retrying" &&
          (row.state !== "stopped" || row.helperId !== null),
      ),
      stopped: needed
        .filter((row) => row.id === row.task.rootTaskId || !stoppedRoots.has(row.task.rootTaskId))
        .map((row) => row.task),
      retrying: source.retrySupported ? cardRows.filter((row) => row.state === "retrying").map((row) => row.task) : [],
    };
  };
  const byAnchor = new Map([...groups].map(([anchorId, group]) => [anchorId, card(group.id, anchorId, group.rows)]));
  const others = unplaced.length ? card("other-tasks", null, unplaced) : null;
  const shownTaskIds = new Set(
    [...byAnchor.values(), ...(others ? [others] : [])].flatMap((item) => item.rows.map((row) => row.id)),
  );
  return { byAnchor, others, rows, shownTaskIds };
}
