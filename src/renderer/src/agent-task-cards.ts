import { type AgentTask, isQueuedAgentReply, type QueueDelivery, type QueueSnapshot } from "@openbot/contracts/ipc";
import type { AgentMessage, AgentProfile } from "@openbot/ui/data";
import type { AgentTaskCardData, AgentTaskRow, AgentTaskState } from "@openbot/ui/features/conversation/AgentTaskCards";
import type { SidebarAgentWait } from "@openbot/ui/features/sidebar/sidebar-agent-states";
import { endedWithoutResult, type TeammateThreads } from "./teammate-thread-results";

const LOOSE_CARD_ID = "other-requests";
const UNFINISHED_STATUS = /^\s*[*_]*Status:?[*_]*:?\s*[*_]*(?:partial|blocked)\b/iu;
const DONE_STATUS = /^\s*[*_]*Status:?[*_]*:?\s*[*_]*done\b/iu;
const UNFINISHED_NOTE = /^Status: blocked\s+Result: OpenBot note, not written by this /u;

export interface AgentTaskCardsSource {
  messages: readonly AgentMessage[];
  drawn: ReadonlySet<string>;
  queue: QueueSnapshot | undefined;
  queueOf?: ((agentId: string) => QueueSnapshot | undefined) | undefined;
  agents: readonly AgentProfile[];
  waits: Record<string, SidebarAgentWait> | undefined;
  teammateThreads?: TeammateThreads | undefined;
  thread?: AgentTask | undefined;
  previous: readonly AgentTaskCardData[];
  rowHomes: Map<string, Pick<AgentTaskCardData, "id" | "anchorId">>;
  answersOnTheWay: Map<string, AgentTaskRow>;
  followUps: Map<string, string | null>;
}

interface TurnRequests {
  id: string;
  messageIds: string[];
  rows: AgentTaskRow[];
}

interface PlacedRow {
  row: AgentTaskRow;
  place: number;
}

export function agentTaskCards(source: AgentTaskCardsSource): readonly AgentTaskCardData[] {
  const replies = (source.queue?.deliveries ?? []).filter(isQueuedAgentReply);
  const resultByRequest = new Map<string, string>();
  const requestByUnfinishedReply = new Map<string, string>();
  const continuedReplies = new Set<string>();
  const continuedRequests = new Map<string, string>();
  const requestByNote = new Map<string, string>();
  const openQuestions = new Map<string, number>();
  const answeredRequest = (messageId: string, agentId: string) => {
    const id = rowId(messageId, agentId);
    return requestByNote.get(id) ?? id;
  };
  for (const [place, { exchange, body }] of source.messages.entries()) {
    if (!exchange?.replyToMessageId) continue;
    const { replyToMessageId, senderAgentId } = exchange;
    if (exchange.direction === "outgoing") {
      for (const agentId of exchange.recipientAgentIds) {
        const id = rowId(exchange.messageId, agentId);
        const replyId = rowId(replyToMessageId, agentId);
        const requestId = requestByUnfinishedReply.get(replyId);
        if (requestId === undefined) continue;
        if (exchange.expectsReply === false) requestByNote.set(id, requestId);
        else if (!continuedReplies.has(replyId)) {
          continuedReplies.add(replyId);
          continuedRequests.set(id, requestId);
          openQuestions.delete(requestId);
        }
      }
      continue;
    }
    const requestId = answeredRequest(replyToMessageId, senderAgentId);
    resultByRequest.set(requestId, body);
    const asks = asksBack(exchange.expectsReply, body);
    if (asks) openQuestions.set(requestId, place);
    else openQuestions.delete(requestId);
    if (asks || UNFINISHED_STATUS.test(body))
      requestByUnfinishedReply.set(rowId(exchange.messageId, senderAgentId), requestId);
  }
  const replyByRequest = new Map<string, QueueDelivery>();
  for (const reply of replies)
    if (reply.sender.kind === "agent" && reply.replyToMessageId)
      replyByRequest.set(answeredRequest(reply.replyToMessageId, reply.sender.agentId), reply);
  const questionByRequest = new Map<string, string>();
  for (const delivery of openQuestionsOf(source.queue?.deliveries, source.messages))
    questionByRequest.set(answeredRequest(delivery.replyToMessageId, delivery.sender.agentId), delivery.text);
  const awaited = new Map(
    (source.thread?.awaitedReplies ?? []).map((reply) => [rowId(reply.messageId, reply.recipientAgentId), reply]),
  );
  const shownReplies = new Set<string>();
  const shownRows = new Set<string>();
  const waitHolders = new Map<string, AgentTaskRow>();
  const turns = new Map<string, TurnRequests>();
  const homes = new Map<string, { turn: TurnRequests; index: number }>();

  for (const message of source.messages) {
    const exchange = message.exchange;
    if (exchange?.direction !== "outgoing" || exchange.expectsReply === false) continue;
    for (const delivery of exchange.deliveries) {
      const agentId = delivery.recipientAgentId;
      const id = rowId(exchange.messageId, agentId);
      const status = awaited.get(id)?.status ?? delivery.status;
      const thread = exchange.recipientThread;
      const queued = replyByRequest.get(id);
      if (queued) shownReplies.add(queued.id);
      if (!queued && status === "cancelled" && !source.agents.some((agent) => agent.id === agentId)) continue;
      const reply = thread && endedWithoutResult(status) ? undefined : queued;
      const delivered = resultByRequest.get(id);
      const arrived = source.answersOnTheWay.get(id)?.replyDeliveryId;
      if (delivered !== undefined && (!openQuestions.has(id) || source.messages.some((item) => item.id === arrived)))
        source.answersOnTheWay.delete(id);
      const result =
        reply?.text ?? (endedWithoutResult(status) ? undefined : (source.answersOnTheWay.get(id)?.result ?? delivered));
      const question = questionByRequest.get(id);
      const state = reply ? replyState(reply) : result === undefined ? deliveryState(status) : "replied";
      const continued = homes.get(continuedRequests.get(id) ?? "");
      const current = continued?.turn.rows[continued.index];
      const first = current && isOpen(current) ? undefined : current;
      const home = first && continued;
      const row: AgentTaskRow = {
        id: first?.id ?? id,
        agentId,
        state,
        request: first?.request ?? message.body,
        ...(result === undefined ? {} : { result }),
        ...(reply ? { replyDeliveryId: reply.id } : {}),
        ...(question === undefined ? {} : { state: "asking", result: question }),
      };
      if (reply && row.state === "replied") source.answersOnTheWay.set(id, row);
      const open = isOpen(row);
      if (thread) addThread(row, agentId, thread, open, source.teammateThreads);
      else if (open) claimWait(waitHolders, agentId, row);
      shownRows.add(id);
      if (home) {
        home.turn.rows[home.index] = row;
        homes.set(id, home);
        continue;
      }
      const turnId = message.turnId ?? message.id;
      const turn = turns.get(turnId) ?? { id: turnId, messageIds: [], rows: [] };
      turn.messageIds.push(message.id);
      homes.set(id, { turn, index: turn.rows.length });
      turn.rows.push(row);
      turns.set(turnId, turn);
    }
  }

  const lastWritten = lastWrittenPlace(source.messages);
  for (const [requestId, place] of openQuestions) {
    const home = homes.get(requestId);
    const row = home?.turn.rows[home.index];
    if (!home || row?.state !== "replied" || row.replyDeliveryId || source.answersOnTheWay.has(requestId)) continue;
    home.turn.rows[home.index] = { ...row, state: "unanswered", awaitsUser: place > lastWritten };
  }

  const loose: AgentTaskRow[] = [];
  for (const [id, { messageId, recipientAgentId, status }] of awaited) {
    if (shownRows.has(id)) continue;
    const request = source.queueOf?.(recipientAgentId)?.deliveries.find((delivery) => delivery.messageId === messageId);
    if (request) source.followUps.set(id, request.replyToMessageId);
    const row: AgentTaskRow = { id, agentId: recipientAgentId, state: deliveryState(status) };
    claimWait(waitHolders, recipientAgentId, row);
    loose.push(row);
  }
  for (const [agentId, row] of waitHolders) {
    const wait = source.waits?.[agentId];
    if (wait) row.wait = wait;
  }
  loose.push(...channelRequestRows(source));
  if (source.thread) return threadCards(source, source.thread, loose);
  for (const reply of replies) {
    if (shownReplies.has(reply.id) || reply.sender.kind !== "agent") continue;
    loose.push({
      id: reply.id,
      agentId: reply.sender.agentId,
      state: replyState(reply),
      result: reply.text,
      replyDeliveryId: reply.id,
    });
  }
  return placeCards(source, [...turns.values()], loose);
}

function threadCards(
  source: AgentTaskCardsSource,
  thread: AgentTask,
  open: readonly AgentTaskRow[],
): readonly AgentTaskCardData[] {
  const { messages, drawn, rowHomes, answersOnTheWay } = source;
  const openIds = new Set(open.map((row) => row.id));
  const answered = new Map<string, PlacedRow>();
  const answer = (agentId: string, requestId: string, body: string, place: number) => {
    const id = rowId(requestId, agentId);
    if (openIds.has(id) || agentId === thread.startedByAgentId) return;
    const row: AgentTaskRow = UNFINISHED_NOTE.test(body)
      ? { id, agentId, state: "failed" }
      : { id, agentId, state: "replied", result: body };
    answered.set(id, { row, place: answered.get(id)?.place ?? place });
    if (place < messages.length) answersOnTheWay.delete(id);
    else answersOnTheWay.set(id, row);
  };
  for (const [place, { exchange, body }] of messages.entries())
    if (exchange?.direction === "incoming" && exchange.replyToMessageId && !asksBack(exchange.expectsReply, body))
      answer(exchange.senderAgentId, exchange.replyToMessageId, body, place);
  for (const { sender, replyToMessageId, expectsReply, text } of thread.queue ?? [])
    if (sender.kind === "agent" && replyToMessageId && expectsReply === false)
      answer(sender.agentId, replyToMessageId, text, messages.length);
  for (const [id, row] of answersOnTheWay)
    if (!answered.has(id) && !openIds.has(id) && drawn.has(rowHomes.get(id)?.anchorId ?? ""))
      answered.set(id, { row, place: messages.length });
  const placed = continueAskedRows(source, thread, [
    ...answered.values(),
    ...open.map((row) => ({ row, place: messages.length })),
  ]);
  const places = new Map(messages.map((message, index) => [message.id, index]));
  const cards = new Map<string, AgentTaskCardData>();
  for (const { row, place } of placed) {
    const start = messages.slice(0, place).findLastIndex(isWrittenByUser);
    const held = rowHomes.get(row.id);
    const keeps = held !== undefined && drawn.has(held.anchorId) && (places.get(held.anchorId) ?? 0) < start;
    const id = keeps ? held.id : (messages[start]?.id ?? LOOSE_CARD_ID);
    const anchorId = keeps ? held.anchorId : requestAnchor(messages.slice(0, place), start, drawn);
    if (anchorId === undefined) continue;
    rowHomes.set(row.id, { id, anchorId });
    const card = cards.get(id);
    cards.set(id, card ? { ...card, rows: [...card.rows, row] } : { id, anchorId, rows: [row] });
  }
  const ranks = new Map([...rowHomes.keys()].map((id, index) => [id, index]));
  const rank = (row: AgentTaskRow) => ranks.get(row.id) ?? ranks.size;
  return [...cards.values()]
    .map((card) => ({ ...card, rows: card.rows.toSorted((left, right) => rank(left) - rank(right)) }))
    .sort((left, right) => (places.get(left.anchorId) ?? 0) - (places.get(right.anchorId) ?? 0));
}

function continueAskedRows(
  { messages, rowHomes, followUps }: AgentTaskCardsSource,
  thread: AgentTask,
  entries: readonly PlacedRow[],
): readonly PlacedRow[] {
  const answeredIds = new Set(entries.map(({ row }) => row.id));
  const questions = new Map<string, PlacedRow>();
  const questionIds = new Map<string, string>();
  const lastWritten = lastWrittenPlace(messages);
  const ask = (
    messageId: string,
    agentId: string,
    requestId: string,
    result: string,
    state: AgentTaskState,
    asked: number,
  ) => {
    const id = rowId(requestId, agentId);
    if (agentId === thread.startedByAgentId || answeredIds.has(id)) return;
    questionIds.set(messageId, id);
    const place = state === "asking" ? (questions.get(id)?.place ?? asked) : asked;
    questions.set(id, { row: { id, agentId, state, result, awaitsUser: place > lastWritten }, place });
  };
  for (const [place, { exchange, body }] of messages.entries())
    if (exchange?.direction === "incoming" && exchange.replyToMessageId && asksBack(exchange.expectsReply, body))
      ask(exchange.messageId, exchange.senderAgentId, exchange.replyToMessageId, body, "unanswered", place);
  for (const { messageId, sender, replyToMessageId, text } of openQuestionsOf(thread.queue, messages))
    ask(messageId, sender.agentId, replyToMessageId, text, "asking", messages.length);
  const placed = [...questions.values(), ...entries].sort((left, right) => left.place - right.place);
  const taken = new Set<string>();
  const continuedBy = new Map<string, PlacedRow>();
  const asked = [...questions.values()].sort((left, right) => left.place - right.place);
  const waiting = new Set<AgentTaskRow["agentId"]>();
  for (const question of asked.toReversed()) {
    const reply = messages.findIndex((message, place) => place > question.place && isReplyOfUser(message));
    const later = asked.find(({ row, place }) => row.agentId === question.row.agentId && place > reply);
    const unlinked = entries.filter(
      ({ row, place }) =>
        row.agentId === question.row.agentId &&
        !row.channel &&
        !isOpen(row) &&
        place > question.place &&
        !followUps.has(row.id) &&
        !taken.has(row.id),
    );
    const next =
      placed.find(({ row }) => questionIds.get(followUps.get(row.id) ?? "") === question.row.id) ??
      unlinked.find(({ place }) => reply !== -1 && place > reply && place < (later?.place ?? Infinity));
    if (!next) {
      if (unlinked.length > 0) question.row.awaitsUser = false;
      else waiting.add(question.row.agentId);
      continue;
    }
    continuedBy.set(question.row.id, next);
    taken.add(next.row.id);
  }
  if (messages.length > 0)
    for (const { row } of entries)
      if (isOpen(row) && !followUps.has(row.id) && !waiting.has(row.agentId)) followUps.set(row.id, null);
  for (const { row } of asked) {
    const home = rowHomes.get(row.id);
    const next = continuedBy.get(row.id);
    if (home && next) rowHomes.set(next.row.id, home);
  }
  return placed
    .filter(({ row }) => !taken.has(row.id))
    .map((first) => {
      let last = first;
      for (let next = continuedBy.get(first.row.id); next; next = continuedBy.get(next.row.id)) last = next;
      return last === first ? first : { ...last, row: { ...last.row, id: first.row.id } };
    });
}

function requestAnchor(
  messages: readonly AgentMessage[],
  start: number,
  drawn: ReadonlySet<string>,
): string | undefined {
  const answers = messages
    .slice(start + 1)
    .filter((message) => message.author === "agent" && !message.exchange && drawn.has(message.id));
  const turnId = answers[0]?.turnId;
  return (
    answers.findLast((message) => message.turnId === turnId)?.id ??
    messages.findLast((message) => drawn.has(message.id))?.id
  );
}

function placeCards(
  source: AgentTaskCardsSource,
  turns: readonly TurnRequests[],
  loose: readonly AgentTaskRow[],
): readonly AgentTaskCardData[] {
  const drawn = source.messages.filter((message) => source.drawn.has(message.id));
  const cards = new Map<string, AgentTaskCardData>();
  const add = (id: string, anchorId: string | undefined, rows: readonly AgentTaskRow[]) => {
    if (anchorId === undefined || rows.length === 0) return;
    const placed = cards.get(anchorId);
    cards.set(anchorId, placed ? { ...placed, rows: [...placed.rows, ...rows] } : { id, anchorId, rows });
  };
  const places = new Map(source.messages.map((message, index) => [message.id, index]));
  const nearest = (messageId: string | undefined) => {
    const place = (messageId && places.get(messageId)) || 0;
    return source.messages.slice(0, place).findLast((message) => source.drawn.has(message.id)) ?? drawn[0];
  };
  for (const turn of turns) {
    const anchorId =
      turn.messageIds.find((id) => source.drawn.has(id)) ??
      drawn.find((message) => message.turnId === turn.id)?.id ??
      nearest(turn.messageIds[0])?.id;
    add(turn.id, anchorId, turn.rows);
  }
  const kept = source.previous.find((card) => card.id === LOOSE_CARD_ID)?.anchorId;
  const newest = drawn.findLast((message) => message.author === "agent") ?? drawn.at(-1);
  add(LOOSE_CARD_ID, kept !== undefined && source.drawn.has(kept) ? kept : newest?.id, loose);
  return [...cards.values()].sort(
    (left, right) => (places.get(left.anchorId) ?? 0) - (places.get(right.anchorId) ?? 0),
  );
}

function isWrittenByUser(message: AgentMessage): boolean {
  return message.author === "you" && !message.exchange;
}

function lastWrittenPlace(messages: readonly AgentMessage[]): number {
  return messages.findLastIndex(isReplyOfUser);
}

function isReplyOfUser(message: AgentMessage): boolean {
  return isWrittenByUser(message) && !message.routine;
}

function isOpen({ state }: AgentTaskRow): boolean {
  return state === "asked" || state === "working";
}

function rowId(messageId: string, agentId: string): string {
  return `${messageId}:${agentId}`;
}

function asksBack(expectsReply: boolean | undefined, text: string): boolean {
  return expectsReply !== false && !DONE_STATUS.test(text);
}

function openQuestionsOf(
  deliveries: readonly QueueDelivery[] | undefined,
  messages: readonly AgentMessage[],
): { messageId: string; sender: { agentId: string }; replyToMessageId: string; text: string }[] {
  const received = new Map(
    messages.flatMap(({ exchange }) =>
      exchange?.direction === "incoming" ? [[exchange.messageId, exchange.expectsReply !== false] as const] : [],
    ),
  );
  return (deliveries ?? []).flatMap(({ messageId, sender, replyToMessageId, status, expectsReply, text }) =>
    sender.kind === "agent" &&
    replyToMessageId &&
    (status === "queued" || status === "starting" || status === "running") &&
    asksBack(received.get(messageId) ?? expectsReply, text)
      ? [{ messageId, sender, replyToMessageId, text }]
      : [],
  );
}

function addThread(
  row: AgentTaskRow,
  agentId: string,
  thread: { taskId: string; title: string },
  open: boolean,
  teammateThreads: TeammateThreads | undefined,
): void {
  const task = teammateThreads?.task(agentId, thread.taskId);
  row.thread = { taskId: thread.taskId, title: task?.title ?? thread.title };
  if (!task || !open) return;
  if (task.progress) row.progress = task.progress;
  const reason = teammateThreads?.waitsFor(task);
  if (reason) row.wait = { kind: "waiting", reason, detail: null };
}

function channelRequestRows(source: AgentTaskCardsSource): AgentTaskRow[] {
  const { queue, thread, agents } = source;
  if (thread && queue?.agentId !== thread.agentId) return [];
  return (queue?.channelRequests ?? []).flatMap((request) => {
    if (request.taskId !== (thread?.id ?? null)) return [];
    const workerIds = request.agentIds.filter((id) => agents.some((agent) => agent.id === id));
    return [
      {
        id: request.id,
        agentId: workerIds[0] ?? null,
        workerIds,
        channel: { id: request.channelId, name: request.channelName },
        state: request.state,
      },
    ];
  });
}

function claimWait(holders: Map<string, AgentTaskRow>, agentId: string, row: AgentTaskRow): void {
  const held = holders.get(agentId);
  if (!held || row.state === "working" || held.state !== "working") holders.set(agentId, row);
}

function deliveryState(status: QueueDelivery["status"]): Exclude<AgentTaskState, "asking" | "unanswered"> {
  switch (status) {
    case "queued":
      return "asked";
    case "starting":
    case "running":
      return "working";
    case "cancelled":
      return "stopped";
    case "failed":
      return "failed";
    case "interrupted":
      return "interrupted";
    default:
      return "replied";
  }
}

function replyState(reply: QueueDelivery): ReturnType<typeof deliveryState> {
  return reply.requestOutcome ? deliveryState(reply.requestOutcome) : "replied";
}
