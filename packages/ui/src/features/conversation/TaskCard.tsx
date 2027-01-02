import {
  Badge,
  Button,
  ChevronDown,
  ChevronRight,
  CircleCheck,
  CirclePause,
  CircleQuestionMark,
  Clock3,
  LoaderCircle,
  RadialProgress,
  UsersRound,
} from "@openbot/ui";
import type { JSX } from "@solidjs/web";
import { createMemo, createSignal, createUniqueId, For, Match, Show, Switch } from "solid-js";
import type { ComposerAgent } from "../../data";
import { useText } from "../../text";
import { AgentAvatar } from "../agents/AgentAvatar";

export type TaskRowState = "queued" | "retrying" | "running" | "asking" | "stopped" | "blocked" | "completed";

export interface TaskRowView {
  title: string;
  line: string;
  owner: string;
  agentId: string | null;
  channel?: boolean;
  state: TaskRowState;
  label: string;
  attention: boolean;
}

export interface TaskBarProps {
  messageId: string;
  onReveal: () => void;
}

type FindAgent = (agentId: string) => ComposerAgent | undefined;

interface TaskSummary {
  title: string;
  agentIds: readonly (string | null)[];
  agent: FindAgent;
  finished: number;
  total: number;
}

interface TaskCardViewState {
  open?: boolean;
  limit?: number;
}

const SHOWN_ROWS = 5;
const MORE_ROWS = 20;
const SHOWN_FACES = 3;

export const TASK_ROW_ORDER = {
  blocked: 0,
  stopped: 1,
  asking: 2,
  retrying: 3,
  running: 4,
  queued: 5,
  completed: 6,
} as const satisfies Record<TaskRowState, number>;

export function sortTaskRows<Row>(rows: readonly Row[], place: (row: Row) => number): readonly Row[] {
  if (rows.length <= SHOWN_ROWS + 1) return rows;
  return [...rows].sort((left, right) => place(left) - place(right));
}

export function currentTaskRow<Row>(rows: readonly Row[], state: (row: Row) => TaskRowState): Row | undefined {
  if (rows.length === 1) return rows[0];
  const first = (wanted: TaskRowState) => rows.find((row) => state(row) === wanted);
  return first("blocked") ?? first("running") ?? first("asking") ?? rows.find((row) => state(row) !== "completed");
}

export function createTaskCardViews() {
  const [views, setViews] = createSignal<ReadonlyMap<string, TaskCardViewState>>(new Map());
  const firstOpen = new Map<string, boolean>();
  return {
    isOpen: (id: string, startsOpen: boolean) => {
      const chosen = views().get(id)?.open ?? firstOpen.get(id);
      if (chosen !== undefined) return chosen;
      firstOpen.set(id, startsOpen);
      return startsOpen;
    },
    limit: (id: string) => views().get(id)?.limit ?? SHOWN_ROWS,
    change: (id: string, next: TaskCardViewState) => {
      setViews((current) => new Map(current).set(id, { ...current.get(id), ...next }));
    },
  };
}

export function TaskFace(props: { agentId: string | null; agent: FindAgent }) {
  const agent = () => (props.agentId ? props.agent(props.agentId) : undefined);
  return <AgentAvatar class="task-face" agent={agent()} seed={agent()?.avatarSeed ?? props.agentId ?? ""} />;
}

function TaskFaces(props: TaskSummary) {
  const agentIds = createMemo(() =>
    [...new Set(props.agentIds.flatMap((agentId) => agentId ?? []))].slice(0, SHOWN_FACES),
  );
  return (
    <span class="task-faces" aria-hidden="true">
      <For each={agentIds()}>{(agentId) => <TaskFace agentId={agentId} agent={props.agent} />}</For>
    </span>
  );
}

function TaskProgress(props: TaskSummary) {
  const { t, format } = useText();
  const done = () => props.finished === props.total;
  return (
    <Show when={props.total > 0}>
      <Badge class="subagents-progress" data-tone={done() ? "done" : "running"}>
        <Show when={!done()} fallback={<CircleCheck class="subagents-ring" aria-hidden="true" />}>
          <RadialProgress
            class="subagents-ring"
            aria-label={t("channel.tasks.progress")}
            value={(props.finished / props.total) * 100}
          />
        </Show>
        <span>
          {t("chat.subagents.progress", {
            finished: format.number(props.finished),
            total: format.number(props.total),
          })}
        </span>
      </Badge>
    </Show>
  );
}

function TaskSummaryParts(props: TaskSummary) {
  return (
    <>
      <TaskFaces {...props} />
      <span class="subagents-group-title">{props.title}</span>
      <TaskProgress {...props} />
    </>
  );
}

export function TaskStateIcon(props: Pick<TaskRowView, "state" | "label" | "attention">) {
  return (
    <span
      class="subagents-status"
      data-state={props.state}
      data-attention={props.attention ? "" : undefined}
      role="img"
      aria-label={props.label}
    >
      <Switch>
        <Match when={props.state === "queued" || props.state === "retrying"}>
          <Clock3 class="subagents-status-icon" aria-hidden="true" />
        </Match>
        <Match when={props.state === "running"}>
          <LoaderCircle class="subagents-status-icon" aria-hidden="true" />
        </Match>
        <Match when={props.state === "asking" || props.state === "blocked"}>
          <CircleQuestionMark class="subagents-status-icon" aria-hidden="true" />
        </Match>
        <Match when={props.state === "stopped"}>
          <CirclePause class="subagents-status-icon" aria-hidden="true" />
        </Match>
        <Match when={props.state === "completed"}>
          <CircleCheck class="subagents-status-icon" aria-hidden="true" />
        </Match>
      </Switch>
    </span>
  );
}

function TaskRowLead(props: { view: TaskRowView; agent: FindAgent }) {
  return (
    <>
      <TaskStateIcon state={props.view.state} label={props.view.label} attention={props.view.attention} />
      <Show
        when={props.view.channel && props.view.agentId === null}
        fallback={<TaskFace agentId={props.view.agentId} agent={props.agent} />}
      >
        <UsersRound class="task-face" aria-hidden="true" />
      </Show>
    </>
  );
}

function TaskRow(props: { view: TaskRowView; agent: FindAgent; selected: boolean; onOpen: (() => void) | undefined }) {
  const { t } = useText();
  return (
    <li>
      <Button
        type="button"
        variant="ghost"
        class={["subagents-row", { "subagents-row-selected": props.selected }]}
        disabled={!props.onOpen}
        aria-current={props.selected ? "true" : undefined}
        aria-description={t("chat.subagents.open", { title: props.view.title, state: props.view.owner })}
        onClick={() => props.onOpen?.()}
      >
        <TaskRowLead view={props.view} agent={props.agent} />
        <span class="subagents-row-copy">
          <span class="subagents-row-title" dir="auto" title={props.view.title}>
            {props.view.title}
          </span>
          <span class="subagents-live">
            <span class="subagents-live-text" dir="auto">
              {props.view.line}
            </span>
          </span>
        </span>
        <ChevronRight class="subagents-row-chevron" aria-hidden="true" />
      </Button>
    </li>
  );
}

export function TaskCard<Row extends { id: string }>(
  props: TaskSummary & {
    id: string;
    anchorId: string | null;
    startsOpen: boolean;
    views: ReturnType<typeof createTaskCardViews>;
    rows: readonly Row[];
    describe: (row: Row) => TaskRowView;
    selected: (row: Row) => boolean;
    onOpen: (row: Row) => (() => void) | undefined;
    children?: JSX.Element;
  },
) {
  const { t, format } = useText();
  const listId = createUniqueId();
  const single = () => props.rows.length === 1;
  const isOpen = () => single() || props.views.isOpen(props.id, props.startsOpen);
  const limit = () => props.views.limit(props.id);
  const rows = createMemo(() => (props.rows.length <= limit() + 1 ? props.rows : props.rows.slice(0, limit())));
  const hidden = () => props.rows.length - rows().length;
  return (
    <div class="task-card" data-task-card={props.anchorId ?? undefined}>
      <section
        class="subagents-group"
        data-kind="subagents"
        data-layout="card"
        data-single-subagent={single() ? "" : undefined}
        aria-label={props.title}
      >
        <Show when={!single()}>
          <Button
            type="button"
            variant="ghost"
            class="subagents-group-header"
            aria-expanded={isOpen() ? "true" : "false"}
            aria-controls={isOpen() ? listId : undefined}
            onClick={() => props.views.change(props.id, { open: !isOpen() })}
          >
            <TaskSummaryParts
              title={props.title}
              agentIds={props.agentIds}
              agent={props.agent}
              finished={props.finished}
              total={props.total}
            />
            <span class="subagents-group-trailing">
              <ChevronRight class="subagents-group-chevron" aria-hidden="true" />
            </span>
          </Button>
        </Show>
        <Show when={isOpen()}>
          <ul id={listId} class="subagents-list">
            <For each={rows()} keyed={(row) => row.id}>
              {(row) => {
                const view = createMemo(() => props.describe(row()));
                return (
                  <TaskRow
                    view={view()}
                    agent={props.agent}
                    selected={props.selected(row())}
                    onOpen={props.onOpen(row())}
                  />
                );
              }}
            </For>
            <Show when={hidden() > 0}>
              <li>
                <Button
                  type="button"
                  variant="ghost"
                  class="task-card-more"
                  onClick={() => props.views.change(props.id, { limit: limit() + MORE_ROWS })}
                >
                  <ChevronDown aria-hidden="true" />
                  {t("channel.tasks.showMore", {
                    shown: format.number(Math.min(MORE_ROWS, hidden())),
                    total: format.number(hidden()),
                  })}
                </Button>
              </li>
            </Show>
          </ul>
        </Show>
        {props.children}
      </section>
    </div>
  );
}

export function TaskCardBar(props: TaskSummary & { current: TaskRowView | undefined; onReveal: () => void }) {
  const single = () => (props.total === 1 ? props.current : undefined);
  return (
    <Button
      type="button"
      variant="ghost"
      class="subagents-dock-bar task-bar no-drag"
      data-single-subagent={single() ? "" : undefined}
      onClick={() => props.onReveal()}
    >
      <Show
        when={single()}
        fallback={
          <TaskSummaryParts
            title={props.title}
            agentIds={props.agentIds}
            agent={props.agent}
            finished={props.finished}
            total={props.total}
          />
        }
      >
        {(view) => (
          <>
            <TaskRowLead view={view()} agent={props.agent} />
            <span class="subagents-row-title" dir="auto" title={view().title}>
              {view().title}
            </span>
          </>
        )}
      </Show>
      <Show when={props.current?.line}>
        {(line) => (
          <span class="subagents-dock-live">
            <span class="subagents-live">
              <span class="subagents-live-text" dir="auto">
                {line()}
              </span>
            </span>
          </span>
        )}
      </Show>
      <ChevronRight class="subagents-dock-chevron" aria-hidden="true" />
    </Button>
  );
}
