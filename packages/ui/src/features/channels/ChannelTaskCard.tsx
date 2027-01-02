import { withCurrentAgentNames } from "@openbot/contracts/chat-tag-references";
import {
  CHANNEL_ASSIGNMENT_LIMIT_CHOICES,
  CHANNEL_ASSIGNMENT_LIMIT_ERROR,
  CHANNEL_ASSIGNMENT_LIMIT_MAX,
  type ChannelMember,
  type ChannelMessage,
  type ChannelTask,
} from "@openbot/contracts/ipc";
import { markdownPreviewText } from "@openbot/contracts/markdown-preview-text";
import {
  Button,
  buttonVariants,
  ChevronDown,
  CirclePause,
  ConfirmDialog,
  DropdownMenu,
  Ellipsis,
  toast,
} from "@openbot/ui";
import type { JSX } from "@solidjs/web";
import {
  type Component,
  createEffect,
  createMemo,
  createSignal,
  For,
  Match,
  onCleanup,
  Show,
  Switch,
  untrack,
} from "solid-js";
import type { ComposerAgent } from "../../data";
import { useText } from "../../text";
import { StepGlyph } from "../conversation/RunGroup";
import { RunPanel } from "../conversation/Subagents";
import {
  createTaskCardViews,
  currentTaskRow,
  sortTaskRows,
  TASK_ROW_ORDER,
  type TaskBarProps,
  TaskCard,
  TaskCardBar,
  TaskFace,
  type TaskRowState,
  type TaskRowView,
  TaskStateIcon,
} from "../conversation/TaskCard";
import {
  buildTaskCards,
  type ChannelTaskCardData,
  type ChannelTaskRow,
  channelTaskTalk,
} from "./channel-task-card-model";
import { stoppedTaskReason } from "./stopped-task-reason";

type RetryAction = "retry-now" | "pause-retry";
type TaskAction = "resume" | "cancel" | RetryAction;

export interface ChannelTaskPanelProps {
  taskId: string;
  onClosePanel: () => void;
  resizer?: JSX.Element | undefined;
}

interface TaskSelection {
  selectedTaskId: string | null;
  onOpenTask: (taskId: string) => void;
}

export interface ChannelTaskCardsInput {
  tasks: () => readonly ChannelTask[];
  messages: () => readonly ChannelMessage[];
  drawn: (entry: ChannelMessage) => boolean;
  archived: () => boolean;
  askingAgentIds: () => ReadonlySet<string>;
  agents: () => readonly ComposerAgent[];
  members: () => readonly Pick<ChannelMember, "agentId">[];
  name: (agentId: string | null) => string;
  channelName: () => string;
  waitReason: (taskId: string) => string | undefined;
  canMove: (taskId: string) => boolean;
  pending: () => boolean;
  retrySupported: () => boolean;
  onResume: (taskId: string, recipientAgentId: string | null) => Promise<boolean>;
  onCancel: () => ((taskId: string) => Promise<boolean>) | undefined;
  onStop: () => ((taskId: string) => void) | undefined;
  cancelEndsOtherWork: (taskId: string) => boolean;
  onRetry: (taskId: string, revision: number, type: RetryAction) => Promise<boolean>;
  assignmentLimit: () => { limit: number; onLimit: (limit: number) => Promise<boolean> } | undefined;
}

export interface ChannelTaskCards {
  MessageTasks: Component<{ messageId: string } & TaskSelection>;
  OtherTasks: Component<TaskSelection>;
  TaskPanel: Component<ChannelTaskPanelProps>;
  TaskBar: Component<TaskBarProps>;
  cardIds: () => ReadonlySet<string>;
  barCardIds: () => readonly string[];
  shownTaskIds: () => ReadonlySet<string>;
}

const BULK_UPDATE_MS = 500;

const PANEL_STATE = {
  queued: "queued",
  running: "running",
  waiting: "running",
  paused: "stopped",
  completed: "completed",
  failed: "stopped",
  cancelled: "stopped",
} as const satisfies Record<ChannelTask["state"], TaskRowState>;

function sameIds(left: ReadonlySet<string>, right: ReadonlySet<string>): boolean {
  return left.size === right.size && [...left].every((id) => right.has(id));
}

export function createChannelTaskCards(input: ChannelTaskCardsInput): ChannelTaskCards {
  const { t, format, sourceText } = useText();
  const [cancel, setCancel] = createSignal<ChannelTask | null>(null);
  const [busy, setBusy] = createSignal(false);
  const [now, setNow] = createSignal(Date.now());
  const views = createTaskCardViews();
  let disposed = false;
  let locked = false;
  onCleanup(() => {
    disposed = true;
  });

  const tasksById = createMemo(() => new Map(input.tasks().map((task) => [task.id, task])));
  const currentCards = () =>
    buildTaskCards({
      tasks: input.tasks(),
      messages: input.messages(),
      drawn: input.drawn,
      archived: input.archived(),
      retrySupported: input.retrySupported(),
      askingAgentIds: input.askingAgentIds(),
    });
  const [frozen, setFrozen] = createSignal<ReturnType<typeof buildTaskCards> | null>(null);
  const cards = createMemo(() => frozen() ?? currentCards());
  const talk = createMemo(() => channelTaskTalk({ tasks: input.tasks(), messages: input.messages() }));
  const cardIds = createMemo((): ReadonlySet<string> => new Set(cards().byAnchor.keys()), { equals: sameIds });
  const shownTaskIds = () => cards().shownTaskIds;
  const barCardIds = createMemo(
    () => {
      const active = [...cards().byAnchor].filter(([, card]) => card.active).reverse();
      const isBlocked = ([, card]: (typeof active)[number]) => card.rows.some((row) => row.state === "blocked");
      return [...active.filter(isBlocked), ...active.filter((entry) => !isBlocked(entry))].map(([id]) => id);
    },
    { equals: (left, right) => left.length === right.length && left.every((id, index) => id === right[index]) },
  );
  createEffect(
    () => [...cards().rows.values()].some((row) => row.state === "retrying"),
    (retrying) => {
      if (!retrying) return;
      setNow(Date.now());
      const timer = setInterval(() => setNow(Date.now()), 1000);
      return () => clearInterval(timer);
    },
  );

  const disabled = createMemo(() => input.pending() || busy());
  const agentById = createMemo(() => new Map(input.agents().map((agent) => [agent.id, agent])));
  const findAgent = (agentId: string) => agentById().get(agentId);
  const withNames = (text: string) => withCurrentAgentNames(text, (agentId) => agentById().get(agentId)?.name);
  const preview = (text: string | undefined) => (text ? markdownPreviewText(withNames(text)) : "");
  const subject = (task: ChannelTask) => preview(task.instruction) || input.name(task.ownerAgentId);
  const canContinue = (tasks: readonly ChannelTask[]) =>
    tasks.every((task) => !task.ownerAgentId || input.members().some((member) => member.agentId === task.ownerAgentId));
  const canceling = () => {
    const task = cancel();
    return task && tasksById().get(task.id)?.revision === task.revision ? task : null;
  };
  const joined = (...parts: (string | undefined)[]) => parts.filter(Boolean).join(" · ");
  const isDone = (card: ChannelTaskCardData) => card.rows.every((row) => row.state === "completed");

  const retryLine = (task: ChannelTask) => {
    const seconds = Math.max(0, Math.ceil(((task.retry?.at ?? now()) - now()) / 1000));
    const time = format.number(seconds, { style: "unit", unit: "second", unitDisplay: "narrow" });
    const fallback = task.retry?.fallback;
    const helper = fallback && t(fallback === "lead" ? "channel.members.lead" : "channel.retry.backupModel");
    return joined(t("channel.retry.in", { time }), helper);
  };
  const withHandoffs = (task: ChannelTask): ChannelTask => ({
    ...task,
    assignmentCount: tasksById().get(task.rootTaskId)?.assignmentCount ?? task.assignmentCount,
  });
  const stopReason = (task: ChannelTask) => stoppedTaskReason(withHandoffs(task), { t, sourceText });
  const openQuestion = (taskId: string) =>
    talk()
      .questions.get(taskId)
      ?.findLast((task) => task.state === "queued" || task.state === "running" || task.state === "waiting");
  const questionText = (question: ChannelTask) =>
    preview(talk().requests.get(question.requestMessageId)?.message.text) || preview(question.instruction);
  const latestAnswer = (taskId: string) => {
    const question = talk().questions.get(taskId)?.at(-1);
    const answer = question && talk().last.get(question.id);
    return question && answer ? { name: input.name(question.ownerAgentId), entry: answer } : undefined;
  };
  const runningLine = (taskId: string) => {
    const own = talk().last.get(taskId);
    const answer = latestAnswer(taskId);
    if (answer && answer.entry.sequence > (own?.sequence ?? 0))
      return t("channel.tasks.says", { name: answer.name, text: preview(answer.entry.message.text) });
    return preview(own?.message.text) || t("chat.taskList.state.active");
  };
  const stateLabel = (row: ChannelTaskRow): string => {
    switch (row.state) {
      case "queued":
        return t("chat.waits.state.waiting");
      case "retrying":
        return t("channel.retry.count", { count: 1 });
      case "running":
        return t("chat.taskList.state.active");
      case "completed":
        return t("chat.taskList.state.done");
      case "blocked":
        return t("channel.tasks.asksYou", { name: input.name(row.helperId) });
      case "asking":
        return t("channel.tasks.waitsFor", { name: input.name(row.helperId) });
      case "stopped":
        return row.helperId === null
          ? t("chat.awaiting.state.stopped")
          : t("channel.tasks.waitsFor", { name: input.name(row.helperId) });
    }
  };
  const rowLine = (row: ChannelTaskRow): string => {
    switch (row.state) {
      case "queued":
        return input.waitReason(row.id) ?? stateLabel(row);
      case "retrying":
        return retryLine(row.task);
      case "running":
        return runningLine(row.id);
      case "completed":
        return preview(talk().last.get(row.id)?.message.text) || stateLabel(row);
      case "blocked":
        return stateLabel(row);
      case "asking": {
        const question = openQuestion(row.id);
        if (!question) return stateLabel(row);
        return t("channel.tasks.asks", { name: input.name(row.helperId), text: questionText(question) });
      }
      case "stopped": {
        const reason = stopReason(row.task);
        if (row.helperId === null) return reason ?? stateLabel(row);
        return reason ? t("channel.tasks.decides", { name: input.name(row.helperId), text: reason }) : stateLabel(row);
      }
    }
  };
  const needsAttention = (row: ChannelTaskRow) =>
    row.state === "blocked" || (row.needsUser && (stopReason(row.task) !== null || row.task.state === "failed"));
  const describe = (row: ChannelTaskRow): TaskRowView => ({
    title: subject(row.task),
    line: rowLine(row),
    owner: input.name(row.task.ownerAgentId),
    agentId: row.task.ownerAgentId,
    state: row.state,
    label: stateLabel(row),
    attention: needsAttention(row),
  });
  const cardTitle = (card: ChannelTaskCardData) => {
    const count = card.rows.length;
    if (isDone(card)) return t("channel.tasks.finished", { count });
    if (card.active) return t("channel.tasks.running", { count });
    const stopped = card.rows.filter((row) => row.state === "stopped").length;
    const retrying = card.rows.filter((row) => row.state === "retrying").length;
    return joined(
      stopped ? t("channel.stoppedTask.count", { count: stopped }) : undefined,
      retrying ? t("channel.retry.count", { count: retrying }) : undefined,
    );
  };

  function announce(
    done: readonly ChannelTask[],
    action: TaskAction,
    agentId: string | null,
    limit: number | undefined,
    endsRequest: boolean,
  ) {
    const [first] = done;
    if (!first || action === "pause-retry") return;
    const owner = input.name(first.ownerAgentId);
    const task = done.length === 1 ? subject(first) : undefined;
    const description = limit === undefined ? task : t("channel.stoppedTask.handoffsNow", { count: limit });
    const title =
      action === "cancel"
        ? t(endsRequest ? "channel.retry.requestCanceled" : "channel.retry.canceled")
        : action === "retry-now"
          ? t("channel.retry.retrying", { name: owner })
          : agentId
            ? t("channel.retry.reassigned", { name: input.name(agentId) })
            : done.length === 1
              ? t("channel.retry.continued", { name: owner })
              : t("channel.retry.continuedAll");
    toast(title, { description });
  }

  async function run(tasks: readonly ChannelTask[], action: TaskAction, agentId: string | null = null, limit?: number) {
    if (locked || disabled()) return;
    locked = true;
    setBusy(true);
    setCancel(null);
    const endsRequest = action === "cancel" && tasks.some((task) => input.cancelEndsOtherWork(task.id));
    const done: ChannelTask[] = [];
    let shownAt = performance.now();
    if (tasks.length > 1) setFrozen(untrack(currentCards));
    try {
      if (limit !== undefined && !(await input.assignmentLimit()?.onLimit(limit))) return;
      for (const task of tasks) {
        if (disposed) break;
        if (tasksById().get(task.id)?.revision !== task.revision) continue;
        const ok =
          action === "cancel"
            ? await input.onCancel()?.(task.id)
            : action === "resume"
              ? await input.onResume(task.id, agentId)
              : await input.onRetry(task.id, task.revision, action);
        if (!ok) break;
        done.push(task);
        if (tasks.length > 1 && performance.now() - shownAt >= BULK_UPDATE_MS) {
          setFrozen(untrack(currentCards));
          await new Promise((resolve) => setTimeout(resolve));
          shownAt = performance.now();
        }
      }
      if (!disposed) announce(done, action, agentId, limit, endsRequest);
    } finally {
      locked = false;
      setFrozen(null);
      setBusy(false);
    }
  }

  function Members(props: {
    task: ChannelTask;
    stopped: boolean;
    available: readonly Pick<ChannelMember, "agentId">[];
  }) {
    return (
      <>
        <div class="ui-menu-label">
          {props.stopped
            ? t("channel.stoppedTask.reassignLabel", { name: input.name(props.task.ownerAgentId) })
            : t("channel.conversation.askSomeoneElse")}
        </div>
        <For each={props.available}>
          {(member) => (
            <DropdownMenu.Item onSelect={() => void run([props.task], "resume", member.agentId)}>
              <TaskFace agentId={member.agentId} agent={findAgent} />
              {input.name(member.agentId)}
            </DropdownMenu.Item>
          )}
        </For>
      </>
    );
  }

  function TaskMenu(props: { task: ChannelTask; stopped: boolean }) {
    const available = createMemo(() => input.members().filter((member) => member.agentId !== props.task.ownerAgentId));
    const canCancel = () => props.stopped && input.onCancel() !== undefined;
    return (
      <Show when={available().length || canCancel()}>
        <DropdownMenu.Root placement="top-end">
          <DropdownMenu.Trigger
            disabled={disabled()}
            class={buttonVariants({ variant: "ghost", size: "icon-xs" })}
            aria-label={`${t("channel.retry.more")} · ${subject(props.task)}`}
            title={t("channel.retry.more")}
          >
            <Ellipsis aria-hidden="true" />
          </DropdownMenu.Trigger>
          <DropdownMenu.Portal>
            <DropdownMenu.Content>
              <Show when={available().length}>
                <Members task={props.task} stopped={props.stopped} available={available()} />
              </Show>
              <Show when={canCancel()}>
                <Show when={available().length}>
                  <DropdownMenu.Separator />
                </Show>
                <DropdownMenu.Item class="ui-action-menu-danger" onSelect={() => setCancel(props.task)}>
                  {t("channel.stoppedTask.cancel")}…
                </DropdownMenu.Item>
              </Show>
            </DropdownMenu.Content>
          </DropdownMenu.Portal>
        </DropdownMenu.Root>
      </Show>
    );
  }

  function ContinueLonger(props: { stopped: readonly ChannelTask[] }) {
    const limitStopped = createMemo(() =>
      props.stopped.filter(
        (task) =>
          task.error === CHANNEL_ASSIGNMENT_LIMIT_ERROR &&
          withHandoffs(task).assignmentCount < CHANNEL_ASSIGNMENT_LIMIT_MAX,
      ),
    );
    const longerLimits = createMemo(() => {
      const limit = input.assignmentLimit()?.limit;
      if (limit === undefined || !limitStopped().length || !canContinue(limitStopped())) return [];
      return CHANNEL_ASSIGNMENT_LIMIT_CHOICES.filter((choice) => choice > limit);
    });
    return (
      <Show when={longerLimits().length}>
        <DropdownMenu.Root placement="top-end">
          <DropdownMenu.Trigger disabled={disabled()} class={buttonVariants({ variant: "ghost", size: "xs" })}>
            {t("channel.stoppedTask.continueLonger")}
            <ChevronDown aria-hidden="true" />
          </DropdownMenu.Trigger>
          <DropdownMenu.Portal>
            <DropdownMenu.Content>
              <div class="ui-menu-label">{t("channel.stoppedTask.handoffMenu")}</div>
              <For each={longerLimits()}>
                {(limit) => (
                  <DropdownMenu.Item onSelect={() => void run(limitStopped(), "resume", null, limit)}>
                    {format.number(limit)}
                  </DropdownMenu.Item>
                )}
              </For>
            </DropdownMenu.Content>
          </DropdownMenu.Portal>
        </DropdownMenu.Root>
      </Show>
    );
  }

  function StoppedActions(props: { task: ChannelTask }) {
    return (
      <>
        <Show when={canContinue([props.task])}>
          <Button
            size="xs"
            variant="secondary"
            disabled={disabled()}
            aria-label={`${t("common.continue")} · ${subject(props.task)}`}
            onClick={() => void run([props.task], "resume")}
          >
            {t("common.continue")}
          </Button>
        </Show>
        <ContinueLonger stopped={[props.task]} />
        <TaskMenu task={props.task} stopped />
      </>
    );
  }

  function RetryActions(props: { task: ChannelTask }) {
    return (
      <>
        <Button
          size="xs"
          variant="secondary"
          disabled={disabled()}
          aria-label={`${t("channel.retry.now")} · ${subject(props.task)}`}
          onClick={() => void run([props.task], "retry-now")}
        >
          {t("channel.retry.now")}
        </Button>
        <Button
          size="xs"
          variant="ghost"
          disabled={disabled()}
          aria-label={`${t("channel.retry.pause")} · ${subject(props.task)}`}
          onClick={() => void run([props.task], "pause-retry")}
        >
          {t("channel.retry.pause")}
        </Button>
      </>
    );
  }

  function CardActions(props: { card: ChannelTaskCardData }) {
    const stopped = () => props.card.stopped;
    const retrying = () => props.card.retrying;
    const single = () => stopped().length + retrying().length === 1;
    const limitStopped = () => stopped().some((task) => task.error === CHANNEL_ASSIGNMENT_LIMIT_ERROR);
    const canContinueAll = () => stopped().length > 1 && canContinue(stopped());
    const hasBulk = () => canContinueAll() || retrying().length > 1 || limitStopped();
    return (
      <Switch>
        <Match when={single() && stopped()[0]}>
          {(task) => (
            <div class="task-card-actions">
              <StoppedActions task={task()} />
            </div>
          )}
        </Match>
        <Match when={single() && retrying()[0]}>
          {(task) => (
            <div class="task-card-actions">
              <RetryActions task={task()} />
            </div>
          )}
        </Match>
        <Match when={!single() && hasBulk()}>
          <div class="task-card-actions">
            <Show when={canContinueAll()}>
              <Button variant="secondary" size="xs" disabled={disabled()} onClick={() => void run(stopped(), "resume")}>
                {t("channel.retry.all")}
              </Button>
            </Show>
            <ContinueLonger stopped={stopped()} />
            <Show when={retrying().length > 1}>
              <Button
                variant="ghost"
                size="xs"
                disabled={disabled()}
                onClick={() => void run(retrying(), "pause-retry")}
              >
                {t("channel.retry.pauseAll")}
              </Button>
            </Show>
          </div>
        </Match>
      </Switch>
    );
  }

  const summary = (card: ChannelTaskCardData) => ({
    title: cardTitle(card),
    agentIds: card.rows.map((row) => row.task.ownerAgentId),
    agent: findAgent,
    finished: card.finished,
    total: card.total,
  });

  function MessageCard(props: { card: ChannelTaskCardData } & TaskSelection) {
    const rows = createMemo(() =>
      sortTaskRows(props.card.rows, (row) => (row.needsUser ? 0 : TASK_ROW_ORDER[row.state])),
    );
    return (
      <TaskCard
        {...summary(props.card)}
        id={props.card.id}
        anchorId={props.card.anchorId}
        startsOpen={props.card.anchorId !== null && !isDone(props.card)}
        views={views}
        rows={rows()}
        describe={describe}
        selected={(row) => props.selectedTaskId === row.id}
        onOpen={(row) => () => props.onOpenTask(row.id)}
      >
        <CardActions card={props.card} />
      </TaskCard>
    );
  }

  function MessageTasks(props: { messageId: string } & TaskSelection) {
    return (
      <Show when={cards().byAnchor.get(props.messageId)}>
        {(card) => <MessageCard card={card()} selectedTaskId={props.selectedTaskId} onOpenTask={props.onOpenTask} />}
      </Show>
    );
  }

  function TaskBar(props: TaskBarProps) {
    const card = createMemo(
      (previous: ChannelTaskCardData | undefined) => cards().byAnchor.get(props.messageId) ?? previous,
    );
    const current = createMemo(() => {
      const row = currentTaskRow(card()?.rows ?? [], ({ state }) => state);
      return row && describe(row);
    });
    return (
      <Show when={card()}>
        {(shown) => <TaskCardBar {...summary(shown())} current={current()} onReveal={() => props.onReveal()} />}
      </Show>
    );
  }

  function PanelText(props: { label: string; text: string }) {
    return (
      <p class="subagents-prompt">
        <span class="subagents-prompt-label">{props.label}</span>
        <span dir="auto">{props.text}</span>
      </p>
    );
  }

  function PanelActions(props: { task: ChannelTask; row: ChannelTaskRow | undefined }) {
    const isActive = () => ["queued", "running", "waiting"].includes(props.task.state);
    const stop = () => (isActive() ? input.onStop() : undefined);
    return (
      <div class="task-card-actions">
        <Switch>
          <Match when={props.row?.needsUser}>
            <StoppedActions task={props.task} />
          </Match>
          <Match when={props.row?.state === "retrying" && input.retrySupported()}>
            <RetryActions task={props.task} />
          </Match>
          <Match when={stop()}>
            {(onStop) => (
              <>
                <Button
                  size="xs"
                  variant="secondary"
                  disabled={disabled()}
                  aria-label={`${t("chat.awaiting.stop")} · ${subject(props.task)}`}
                  onClick={() => onStop()(props.task.id)}
                >
                  {t("chat.awaiting.stop")}
                </Button>
                <Show when={props.task.state === "queued" && input.canMove(props.task.id)}>
                  <TaskMenu task={props.task} stopped={false} />
                </Show>
              </>
            )}
          </Match>
        </Switch>
      </div>
    );
  }

  function TaskDetail(props: { task: ChannelTask }) {
    const row = () => cards().rows.get(props.task.id);
    const state = () => row()?.state ?? PANEL_STATE[props.task.state];
    const label = () => {
      const shown = row();
      if (shown) return stateLabel(shown);
      if (state() === "stopped") return t("chat.awaiting.state.stopped");
      return state() === "completed"
        ? t("chat.taskList.state.done")
        : state() === "queued"
          ? t("chat.waits.state.waiting")
          : t("chat.taskList.state.active");
    };
    const attention = () => {
      const shown = row();
      return shown !== undefined && needsAttention(shown);
    };
    const from = () => {
      const parent = props.task.parentTaskId ? tasksById().get(props.task.parentTaskId) : undefined;
      if (parent) return input.name(parent.ownerAgentId);
      return talk().requests.get(props.task.requestMessageId)?.author.name ?? input.channelName();
    };
    const messages = createMemo(() =>
      input
        .messages()
        .filter(
          (entry) =>
            entry.taskId === props.task.id &&
            entry.author.kind === "agent" &&
            !entry.superseded &&
            entry.message.text.trim() !== "",
        ),
    );
    const isCompleted = () => props.task.state === "completed";
    const steps = () => (isCompleted() ? messages().slice(0, -1) : messages());
    const questions = createMemo(() =>
      (talk().questions.get(props.task.id) ?? []).map((question) => ({
        id: question.id,
        lead: input.name(question.ownerAgentId),
        text: questionText(question),
        answer: preview(talk().last.get(question.id)?.message.text),
      })),
    );
    const reason = () => (state() === "stopped" || state() === "blocked" ? stopReason(props.task) : null);
    return (
      <section class="subagents-panel-detail channel-task-panel" aria-label={subject(props.task)}>
        <div class="subagents-panel-head">
          <TaskStateIcon state={state()} label={label()} attention={attention()} />
          <TaskFace agentId={props.task.ownerAgentId} agent={findAgent} />
          <h3 dir="auto">{subject(props.task)}</h3>
        </div>
        <p class="subagents-panel-meta">{joined(input.name(props.task.ownerAgentId), label())}</p>
        <PanelActions task={props.task} row={row()} />
        <PanelText label={t("chat.subagents.taskFrom", { name: from() })} text={withNames(props.task.instruction)} />
        <Show when={steps().length > 0}>
          <ol class="subagents-step-list" aria-label={t("chat.subagents.steps", { title: subject(props.task) })}>
            <For each={steps()} keyed={(entry) => entry.id}>
              {(entry) => (
                <li class="subagents-step" data-kind="text">
                  <StepGlyph kind="text" class="subagents-step-glyph" />
                  <span class="subagents-step-text" dir="auto">
                    {preview(entry().message.text)}
                  </span>
                </li>
              )}
            </For>
          </ol>
        </Show>
        <For each={questions()} keyed={(question) => question.id}>
          {(question) => (
            <>
              <PanelText
                label={t("channel.tasks.asked", {
                  name: input.name(props.task.ownerAgentId),
                  lead: question().lead,
                })}
                text={question().text}
              />
              <Show when={question().answer}>
                {(answer) => <PanelText label={t("channel.tasks.answer", { name: question().lead })} text={answer()} />}
              </Show>
            </>
          )}
        </For>
        <Show when={reason()}>{(text) => <PanelText label={t("chat.awaiting.state.stopped")} text={text()} />}</Show>
        <Show when={isCompleted() && messages().at(-1)}>
          {(entry) => <PanelText label={t("chat.teammateReply.result")} text={preview(entry().message.text)} />}
        </Show>
      </section>
    );
  }

  function TaskPanel(props: ChannelTaskPanelProps) {
    return (
      <RunPanel title={t("workflow.agent.task")} onClosePanel={() => props.onClosePanel()} resizer={props.resizer}>
        <Show when={tasksById().get(props.taskId)}>{(task) => <TaskDetail task={task()} />}</Show>
      </RunPanel>
    );
  }

  function OtherTasks(props: TaskSelection) {
    const cancelDescription = () => {
      const task = canceling();
      if (!task) return t("channel.retry.confirm");
      const effect = input.cancelEndsOtherWork(task.id) ? "channel.retry.confirmRequest" : "channel.retry.confirm";
      return `${subject(task)} — ${t(effect)}`;
    };
    return (
      <>
        <Show when={cards().others}>
          {(card) => (
            <div class="channel-task-others">
              <MessageCard card={card()} selectedTaskId={props.selectedTaskId} onOpenTask={props.onOpenTask} />
            </div>
          )}
        </Show>
        <ConfirmDialog
          open={canceling() !== null}
          title={t("channel.stoppedTask.cancel")}
          confirmLabel={t("channel.stoppedTask.cancel")}
          description={cancelDescription()}
          cancelLabel={t("common.back")}
          initialFocus="cancel"
          icon={<CirclePause />}
          onCancel={() => setCancel(null)}
          onConfirm={() => {
            const task = canceling();
            if (task) void run([task], "cancel");
          }}
        />
      </>
    );
  }

  return { MessageTasks, OtherTasks, TaskPanel, TaskBar, cardIds, barCardIds, shownTaskIds };
}
