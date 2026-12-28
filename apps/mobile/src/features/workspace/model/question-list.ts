import type { AgentEvent, AgentRuntimePrompt, TeamRealtimeEvent } from "@openbot/contracts/ipc";
import { pendingPromptsSurelyWhole } from "@openbot/contracts/team-protocol/pending-prompts-v1";
import { type MobileAgentActivities, reduceAgentActivity } from "./agent-activity";
import { type IsTaskThread, isSameQuestion, type MobileThreadWait, threadWait } from "./thread-waits";

type QuestionKey = Pick<AgentRuntimePrompt, "agentId" | "requestId">;

const questionKey = ({ agentId, requestId }: QuestionKey) => `${agentId}\n${String(requestId)}`;

export interface QuestionListRead {
  prompts: readonly AgentRuntimePrompt[];
  asked: ReadonlySet<string>;
  ended: ReadonlySet<string>;
  withoutKnown: MobileAgentActivities;
}

interface PendingRead {
  asked: Set<string>;
  ended: Set<string>;
  withoutKnown: MobileAgentActivities;
  again: boolean;
}

export class QuestionListReads {
  readonly #reads = new Map<string, PendingRead>();
  readonly #list: (serverId: string) => Promise<AgentRuntimePrompt[] | null>;
  readonly #apply: (serverId: string, read: QuestionListRead) => void;

  constructor(
    list: (serverId: string) => Promise<AgentRuntimePrompt[] | null>,
    apply: (serverId: string, read: QuestionListRead) => void,
  ) {
    this.#list = list;
    this.#apply = apply;
  }

  receive(
    serverId: string,
    event: AgentEvent | TeamRealtimeEvent,
    chatEvent: AgentEvent | TeamRealtimeEvent | null,
    activities: MobileAgentActivities,
  ): void {
    const read = this.#reads.get(serverId);
    if (event.type === "runtime-snapshot") {
      if (event.snapshot.attentionComplete) {
        this.#reads.delete(serverId);
        return;
      }
      const withoutKnown = chatEvent ? reduceAgentActivity(activities, chatEvent) : activities;
      if (read) Object.assign(read, { again: true, withoutKnown });
      else this.#start(serverId, withoutKnown);
      return;
    }
    if (!read) return;
    if (event.type === "prompt") read.asked.add(questionKey(event));
    else if (event.type === "agent-input-resolved" && event.kind === "prompt") read.ended.add(questionKey(event));
    if (chatEvent) read.withoutKnown = reduceAgentActivity(read.withoutKnown, chatEvent);
  }

  #start(serverId: string, withoutKnown: MobileAgentActivities): void {
    const read: PendingRead = { asked: new Set(), ended: new Set(), withoutKnown, again: false };
    this.#reads.set(serverId, read);
    void this.#list(serverId)
      .then((prompts) => {
        if (prompts && this.#reads.get(serverId) === read) this.#apply(serverId, { prompts, ...read });
      })
      .catch(() => undefined)
      .finally(() => {
        if (this.#reads.get(serverId) !== read) return;
        this.#reads.delete(serverId);
        if (read.again) this.#start(serverId, read.withoutKnown);
      });
  }
}

export function withKnownQuestions<Event extends AgentEvent | TeamRealtimeEvent>(
  event: Event,
  waits: readonly MobileThreadWait[],
  isTaskThread: IsTaskThread,
): Event {
  if (event.type !== "runtime-snapshot" || event.snapshot.attentionComplete) return event;
  const { snapshot } = event;
  const known = waits.flatMap((wait) => {
    const { reason, questions, requestId, agentId, threadId, turnId } = wait;
    return reason === "question" &&
      questions &&
      !wait.task &&
      !isTaskThread(agentId, threadId) &&
      !snapshot.pendingPrompts.some((prompt) => isSameQuestion(prompt, wait))
      ? [{ requestId, agentId, threadId, turnId, questions }]
      : [];
  });
  return known.length === 0
    ? event
    : { ...event, snapshot: { ...snapshot, pendingPrompts: [...known, ...snapshot.pendingPrompts] } };
}

export function applyQuestionList(
  current: readonly MobileThreadWait[],
  { prompts, asked, ended }: QuestionListRead,
  isTaskThread: IsTaskThread,
): { waits: readonly MobileThreadWait[]; closed: MobileThreadWait[]; shown: AgentRuntimePrompt[] } {
  const open = prompts.filter((prompt) => !ended.has(questionKey(prompt)));
  const listsAll = pendingPromptsSurelyWhole(prompts);
  const closed = current.filter(
    (wait) =>
      listsAll &&
      wait.reason === "question" &&
      !asked.has(questionKey(wait)) &&
      !open.some((prompt) => isSameQuestion(prompt, wait)),
  );
  const added = open.filter(
    (prompt) => !current.some((wait) => wait.reason === "question" && isSameQuestion(wait, prompt)),
  );
  const changedAgents = new Set([...closed, ...added].map((request) => request.agentId));
  return {
    waits:
      changedAgents.size === 0
        ? current
        : [
            ...current.filter((wait) => !closed.includes(wait)),
            ...added.map((prompt) => threadWait(prompt, "question", isTaskThread)),
          ],
    closed,
    shown: open.filter((prompt) => changedAgents.has(prompt.agentId)),
  };
}

export function withoutClosedQuestions(
  current: MobileAgentActivities,
  closed: readonly MobileThreadWait[],
  withoutKnown: MobileAgentActivities,
): MobileAgentActivities {
  const ended = Object.entries(current).filter(
    ([agentId, activity]) =>
      activity.phase === "waiting" &&
      activity.reason === "question" &&
      closed.some((wait) => wait.agentId === agentId && wait.turnId === activity.turnId),
  );
  if (ended.length === 0) return current;
  const next = { ...current };
  for (const [agentId] of ended) {
    const masked = withoutKnown[agentId];
    if (masked) next[agentId] = masked;
    else delete next[agentId];
  }
  return next;
}
