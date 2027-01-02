import { type AgentTask, isQueuedAgentReply, type QueueDelivery, type QueueSnapshot } from "@openbot/contracts/ipc";
import type { AgentMessage, AgentProfile } from "@openbot/ui/data";
import type { AgentTaskCardData, AgentTaskRow, AgentTaskState } from "@openbot/ui/features/conversation/AgentTaskCards";
import type { SidebarAgentWait } from "@openbot/ui/features/sidebar/sidebar-agent-states";
import { endedWithoutResult, type TeammateThreads } from "./teammate-thread-results";

const LOOSE_CARD_ID = "other-requests";
const UNFINISHED_STATUS = /^Status: (?:partial|blocked)\b/u;
const DONE_STATUS = /^Status: done\b/u;
const UNFINISHED_NOTE = /^Status: blocked\s+Result: OpenBot note, not written by this /u;

export interface AgentTaskCardsSource {
  messages: readonly AgentMessage[];
  drawn: ReadonlySet<string>;
  queue: QueueSnapshot | undefined;
  agents: readonly AgentProfile[];
  waits: Record<string, SidebarAgentWait> | undefined;
  teammateThreads?: TeammateThreads | undefined;
  thread?: AgentTask | undefined;
  previous: readonly AgentTaskCardData[];
  rowHomes: Map<string, Pick<AgentTaskCardData, "id" | "anchorId">>;
  answersOnTheWay: Map<string, AgentTaskRow>;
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
  const replyByRequest = new Map<string, QueueDelivery>();
  for (const reply of replies)
    if (reply.sender.kind === "agent" && reply.replyToMessageId)
      replyByRequest.set(rowId(reply.replyToMessageId, reply.sender.agentId), reply);
  const resultByRequest = new Map<string, string>();
  const requestByUnfinishedReply = new Map<string, string>();
  const continuedRequests = new Map<string, string>();
  const requestByNote = new Map<string, string>();
  const openQuestions = new Map<string, string>();
  const questionPlaces = new Map<string, number>();
  for (const [place, { exchange, body }] of source.messages.entries()) {
    if (!exchange) continue;
    const { replyToMessageId, senderAgentId } = exchange;
    if (exchange.direction === "outgoing") {
      for (const agentId of exchange.recipientAgentIds) {
        const id = rowId(exchange.messageId, agentId);
        const requestId =
          requestByUnfinishedReply.get(rowId(replyToMessageId ?? "", agentId)) ?? openQuestions.get(agentId);
        if (requestId === undefined) continue;
        if (exchange.expectsReply === false) requestByNote.set(id, requestId);
        else {
          continuedRequests.set(id, requestId);
          openQuestions.delete(agentId);
        }
      }
      continue;
    }
    if (!replyToMessageId) continue;
    const answeredId = rowId(replyToMessageId, senderAgentId);
    const requestId = requestByNote.get(answeredId) ?? answeredId;
    resultByRequest.set(requestId, body);
    const asks = asksBack(exchange.expectsReply, body);
    if (asks) {
      openQuestions.set(senderAgentId, requestId);
      questionPlaces.set(requestId, place);
    } else if (openQuestions.get(senderAgentId) === requestId) openQuestions.delete(senderAgentId);
    if (asks || UNFINISHED_STATUS.test(body))
      requestByUnfinishedReply.set(rowId(exchange.messageId, senderAgentId), requestId);
  }
  const questionByRequest = new Map<string, string>();
  for (const delivery of source.queue?.deliveries ?? [])
    if (delivery.sender.kind === "agent" && delivery.replyToMessageId && isOpenQuestion(delivery))
      questionByRequest.set(rowId(delivery.replyToMessageId, delivery.sender.agentId), delivery.text);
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
      if (delivered !== undefined) source.answersOnTheWay.delete(id);
      const result =
        reply?.text ?? (endedWithoutResult(status) ? undefined : (delivered ?? source.answersOnTheWay.get(id)?.result));
      const question = questionByRequest.get(id);
      const state = reply ? replyState(reply) : result === undefined ? deliveryState(status) : "replied";
      const home = homes.get(continuedRequests.get(id) ?? "");
      const first = home?.turn.rows[home.index];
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
      const open = row.state === "asked" || row.state === "working";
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

  const lastWritten = source.messages.findLastIndex(isWrittenByUser);
  for (const requestId of openQuestions.values()) {
    const home = homes.get(requestId);
    const row = home?.turn.rows[home.index];
    if (home && row?.state === "replied")
      home.turn.rows[home.index] = {
        ...row,
        state: "unanswered",
        awaitsUser: (questionPlaces.get(requestId) ?? -1) > lastWritten,
      };
  }

  const loose: AgentTaskRow[] = [];
  for (const [id, { recipientAgentId, status }] of awaited) {
    if (shownRows.has(id)) continue;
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
    if (exchange?.direction === "incoming" && exchange.replyToMessageId && exchange.expectsReply === false)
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
  { messages, rowHomes }: AgentTaskCardsSource,
  thread: AgentTask,
  entries: readonly PlacedRow[],
): readonly PlacedRow[] {
  const questions: PlacedRow[] = [];
  const lastWritten = messages.findLastIndex(isWrittenByUser);
  const ask = (agentId: string, requestId: string, result: string, state: AgentTaskState, place: number) => {
    if (agentId !== thread.startedByAgentId)
      questions.push({
        row: { id: rowId(requestId, agentId), agentId, state, result, awaitsUser: place > lastWritten },
        place,
      });
  };
  for (const [place, { exchange, body }] of messages.entries())
    if (exchange?.direction === "incoming" && exchange.replyToMessageId && asksBack(exchange.expectsReply, body))
      ask(exchange.senderAgentId, exchange.replyToMessageId, body, "unanswered", place);
  for (const delivery of thread.queue ?? [])
    if (delivery.sender.kind === "agent" && delivery.replyToMessageId && isOpenQuestion(delivery))
      ask(delivery.sender.agentId, delivery.replyToMessageId, delivery.text, "asking", messages.length);
  const placed = [...entries];
  for (const question of questions.reverse()) {
    const { id, agentId } = question.row;
    if (placed.some(({ row }) => row.id === id)) continue;
    const next = placed.findIndex(
      ({ row, place }) => row.agentId === agentId && !row.channel && place > question.place,
    );
    const continued = placed[next];
    if (!continued) {
      placed.push(question);
      continue;
    }
    const home = rowHomes.get(id);
    if (home) rowHomes.set(continued.row.id, home);
    placed[next] = { ...continued, row: { ...continued.row, id } };
  }
  return placed;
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

function rowId(messageId: string, agentId: string): string {
  return `${messageId}:${agentId}`;
}

function asksBack(expectsReply: boolean | undefined, text: string): boolean {
  return expectsReply !== false && !DONE_STATUS.test(text);
}

function isOpenQuestion({ status, expectsReply, text }: QueueDelivery): boolean {
  return asksBack(expectsReply, text) && (status === "queued" || status === "starting" || status === "running");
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

function deliveryState(status: QueueDelivery["status"]): AgentTaskState {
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

function replyState(reply: QueueDelivery): AgentTaskState {
  return reply.requestOutcome ? deliveryState(reply.requestOutcome) : "replied";
}
