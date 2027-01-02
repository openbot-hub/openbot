import {
  CHANNEL_OWNER_PAUSE_KEYS,
  type ChannelTask,
  isChannelQuestionTask,
  isChannelReplyTask,
} from "@openbot/contracts/ipc";
import { sourceText } from "@openbot/i18n/source";

const STOPPED_PART_CHARACTERS = 300;
const STOPPED_PARTS_SHOWN = 12;

export type TaskLookup = (id: string) => ChannelTask | null | undefined;

const PAUSES_FOR_THE_OWNER: ReadonlySet<string> = new Set(CHANNEL_OWNER_PAUSE_KEYS.map((key) => sourceText(key)));

export function settled(task: ChannelTask): boolean {
  return task.state === "completed" || (task.state === "failed" && isChannelReplyTask(task));
}

export function stoppedByItself(task: ChannelTask): boolean {
  if (settled(task) || task.parentTaskId === null || task.retry?.at != null) return false;
  return task.state === "failed" || (task.state === "paused" && PAUSES_FOR_THE_OWNER.has(task.error ?? ""));
}

function blockedByStoppedTask(task: ChannelTask, lookup: TaskLookup, seen: Set<string>): boolean {
  if (task.state !== "queued" || seen.has(task.id)) return false;
  seen.add(task.id);
  return task.dependencies.some((id) => {
    const dependency = lookup(id);
    return (
      dependency != null &&
      dependency.parentTaskId !== task.id &&
      (stoppedByItself(dependency) || blockedByStoppedTask(dependency, lookup, seen))
    );
  });
}

export function endedForOwner(owner: ChannelTask, task: ChannelTask, lookup: TaskLookup): boolean {
  if (settled(task)) return true;
  return (
    task.parentTaskId === owner.id && (stoppedByItself(task) || blockedByStoppedTask(task, lookup, new Set<string>()))
  );
}

export function waitsForDependency(task: ChannelTask, lookup: TaskLookup): boolean {
  return task.dependencies.some((id) => {
    const dependency = lookup(id);
    return !dependency || !endedForOwner(task, dependency, lookup);
  });
}

function isWorkingFor(owner: ChannelTask, task: ChannelTask | null | undefined, lookup: TaskLookup): boolean {
  if (task?.parentTaskId !== owner.id) return false;
  if (task.state === "running" || task.state === "waiting") return true;
  return task.state === "queued" && task.dependencies.every((id) => lookup(id)?.state === "completed");
}

export function ownerHandlesStop(task: ChannelTask, lookup: TaskLookup): boolean {
  const owner = task.parentTaskId ? lookup(task.parentTaskId) : null;
  if (!owner || isChannelReplyTask(task)) return false;
  if (owner.state === "queued" || owner.state === "running") return true;
  if (owner.state !== "waiting") return stoppedByItself(owner) && ownerHandlesStop(owner, lookup);
  if (owner.retry?.at != null) return true;
  const withStop: TaskLookup = (id) => (id === task.id ? { ...task, state: "failed", retry: undefined } : lookup(id));
  return (
    !waitsForDependency(owner, withStop) || owner.dependencies.some((id) => isWorkingFor(owner, withStop(id), withStop))
  );
}

export function releasedParent(tasks: readonly ChannelTask[], changed: ChannelTask): ChannelTask[] {
  const byId = new Map(tasks.map((task) => [task.id, task]));
  byId.set(changed.id, changed);
  const parent = changed.parentTaskId ? byId.get(changed.parentTaskId) : undefined;
  if (parent?.state !== "waiting" || parent.retry?.at != null || waitsForDependency(parent, (id) => byId.get(id)))
    return [];
  return [{ ...parent, state: "queued", revision: parent.revision + 1 }];
}

export function questionRecipient(task: ChannelTask, lookup: TaskLookup): ChannelTask | null {
  const parent = task.parentTaskId ? (lookup(task.parentTaskId) ?? null) : null;
  if (!parent || !isChannelQuestionTask(task)) return parent;
  const answering = questionRecipient(parent, lookup);
  return answering?.parentTaskId ? (lookup(answering.parentTaskId) ?? null) : null;
}

export function stoppedPartLine(task: ChannelTask, owner: string): string {
  const line = (text: string) => text.replace(/\s+/gu, " ").trim().slice(0, STOPPED_PART_CHARACTERS);
  return `- ${task.id}, ${owner}: ${line(task.instruction)} Failed: ${line(task.error ?? "")}`;
}

export function stoppedPartsText(owner: ChannelTask, tasks: readonly ChannelTask[]): string | null {
  const parts = tasks.filter(
    (task) => task.parentTaskId === owner.id && owner.dependencies.includes(task.id) && stoppedByItself(task),
  );
  if (parts.length === 0) return null;
  const lines = parts.slice(0, STOPPED_PARTS_SHOWN).map((task) => stoppedPartLine(task, task.ownerAgentId ?? ""));
  const rest = parts.length - lines.length;
  if (rest > 0) lines.push(`- ${rest} more: see dependencyTasks with the state failed or paused.`);
  return `These subtasks that you gave out stopped:\n${lines.join("\n")}\nYou are responsible for them. Look at the reason, then choose: give the work out again with channel_assign and replacesTaskIds (the same member can try again, or choose another member), do that part yourself, or finish without it and say in your answer what is missing. When the result of a stopped subtask is unknown, check it before you repeat an action. Ask the user only when you cannot decide.`;
}
