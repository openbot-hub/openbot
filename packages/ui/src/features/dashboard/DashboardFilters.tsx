import {
  currentDashboardMonth,
  currentDashboardWeek,
  currentDashboardYear,
  dashboardFilterChanges,
  formatDashboardPeriod,
  orderDashboardFilters,
  stepDashboardMonth,
  stepDashboardWeek,
  stepDashboardYear,
} from "@openbot/contracts/dashboard-filters";
import {
  dashboardWeekAt,
  dashboardWeekIndex,
  dashboardWeekInYear,
  dashboardWeekMonth,
  dashboardWeekOfDay,
  dashboardWeekStart,
  MAX_DASHBOARD_WEEK,
  MIN_DASHBOARD_WEEK,
} from "@openbot/contracts/dashboard-weeks";
import type { DashboardFilter } from "@openbot/contracts/ipc";
import type { AppTextKey } from "@openbot/i18n";
import {
  Button,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  DropdownMenu,
  IconButton,
  Popover,
  StableLabel,
} from "@openbot/ui";
import { useText } from "@openbot/ui/text";
import { createEffect, createMemo, createSignal, For, flush, Show, untrack } from "solid-js";
import { MenuMark } from "../../components/MenuMark";

export interface DashboardFiltersControl {
  filters: readonly DashboardFilter[];
  onSet: (filterId: string, value: string | null) => void;
  onClear: (tabId: string | null) => void;
}

type PeriodKind = "week" | "month" | "year";

interface FilterControlProps {
  filter: DashboardFilter;
  canChange: boolean;
  onSet: (value: string | null) => void;
}

const PAGE_SIZE = 12;
const WEEK_ROWS = 6;
const MIN_YEAR = 1900;
const MAX_YEAR = 9999;
const DAY_MS = 86_400_000;
const WEEK_DAYS = [0, 1, 2, 3, 4, 5, 6] as const;

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

function monthIndex(year: number, month: number): number {
  return year * 12 + month - 1;
}

function readWeek(key: string): number {
  return dashboardWeekIndex(key) ?? 0;
}

interface PeriodPicker {
  min: number;
  max: number;
  maxPage: number;
  minPage: number;
  columns: number;
  label: AppTextKey;
  pageLabel: AppTextKey;
  nowLabel: AppTextKey;
  read: (key: string) => number;
  write: (index: number) => string;
  pageOf: (index: number) => number;
  cells: (page: number) => number[];
  turn: (page: number, direction: number) => number;
  known: (period: string) => string | null;
  near: (today: string, scope: string) => number;
  current: () => string;
  step: (value: string, delta: number) => string;
}

function gridCells(page: number): number[] {
  return Array.from({ length: PAGE_SIZE }, (_, offset) => page + offset);
}

const PERIODS: Readonly<Record<PeriodKind, PeriodPicker>> = {
  week: {
    min: MIN_DASHBOARD_WEEK,
    max: MAX_DASHBOARD_WEEK,
    minPage: monthIndex(MIN_YEAR, 1),
    maxPage: monthIndex(MAX_YEAR, 12),
    columns: 1,
    label: "dashboard.filters.kind.week",
    pageLabel: "dashboard.filters.kind.month",
    nowLabel: "dashboard.filters.thisWeek",
    read: readWeek,
    write: dashboardWeekAt,
    pageOf: (index) => {
      const { year, month } = dashboardWeekMonth(index);
      return monthIndex(year, month);
    },
    cells: (page) => {
      const first = dashboardWeekOfDay(Math.floor(page / 12), (page % 12) + 1, 1);
      return Array.from({ length: WEEK_ROWS }, (_, offset) => first + offset);
    },
    turn: (page, direction) => page + direction,
    known: (period) => (dashboardWeekIndex(period) === null ? null : period),
    near: (today, scope) => {
      const year = Number(scope.slice(0, 4));
      if (scope.length === 4) return dashboardWeekInYear(readWeek(today), year);
      return dashboardWeekOfDay(year, Number(scope.slice(5)), 4);
    },
    current: () => currentDashboardWeek(),
    step: (value, delta) => stepDashboardWeek(value, delta),
  },
  month: {
    min: monthIndex(MIN_YEAR, 1),
    max: monthIndex(MAX_YEAR, 12),
    minPage: monthIndex(MIN_YEAR, 1),
    maxPage: monthIndex(MAX_YEAR, 1),
    columns: 3,
    label: "dashboard.filters.kind.month",
    pageLabel: "dashboard.filters.kind.year",
    nowLabel: "dashboard.filters.thisMonth",
    read: (key) => monthIndex(Number(key.slice(0, 4)), Number(key.slice(5, 7))),
    write: (index) => `${Math.floor(index / 12)}-${String((index % 12) + 1).padStart(2, "0")}`,
    pageOf: (index) => index - (index % 12),
    cells: gridCells,
    turn: (page, direction) => page + direction * PAGE_SIZE,
    known: (period) => (period.length === 7 ? period : null),
    near: (today, scope) => monthIndex(Number(scope.slice(0, 4)), Number(today.slice(5, 7))),
    current: () => currentDashboardMonth(),
    step: (value, delta) => stepDashboardMonth(value, delta),
  },
  year: {
    min: MIN_YEAR,
    max: MAX_YEAR,
    minPage: MIN_YEAR,
    maxPage: MAX_YEAR - PAGE_SIZE + 1,
    columns: 3,
    label: "dashboard.filters.kind.year",
    pageLabel: "dashboard.filters.kind.year",
    nowLabel: "dashboard.filters.thisYear",
    read: (key) => Number(key.slice(0, 4)),
    write: (index) => String(index),
    pageOf: (index) => Math.min(MAX_YEAR - PAGE_SIZE + 1, index - (index % 10)),
    cells: gridCells,
    turn: (page, direction) => page + direction * PAGE_SIZE,
    known: (period) => (dashboardWeekIndex(period) === null ? period.slice(0, 4) : null),
    near: (today) => Number(today),
    current: () => currentDashboardYear(),
    step: (value, delta) => stepDashboardYear(value, delta),
  },
};

function PeriodFilterControl(
  props: FilterControlProps & { kind: PeriodKind; scope: string | null; periods: readonly string[] },
) {
  const { t, format } = useText();
  const period = () => PERIODS[props.kind];
  const known = createMemo(
    () => new Set(props.periods.map((value) => period().known(value)).filter((value) => value !== null)),
  );
  const openAt = () => {
    if (props.filter.value !== null) return period().read(props.filter.value);
    const today = period().current();
    const now = period().read(today);
    if (props.scope !== null) {
      const near = period().near(today, props.scope);
      return period().pageOf(near) === period().pageOf(now) ? now : near;
    }
    const indexes = [...known()].map((value) => period().read(value));
    const shownNow = period().cells(period().pageOf(now));
    return indexes.length === 0 || indexes.some((index) => shownNow.includes(index)) ? now : Math.max(...indexes);
  };
  const [open, setOpen] = createSignal(false);
  const [page, setPage] = createSignal(untrack(() => period().pageOf(openAt())));
  const [cursor, setCursor] = createSignal(untrack(openAt));
  let grid: HTMLFieldSetElement | undefined;
  let trigger: HTMLElement | undefined;

  const active = () => props.filter.value !== null;
  const defaultLabel = () => props.filter.label === t(period().label);
  const shown = () => {
    if (props.filter.value === null) return t("dashboard.filters.all");
    return formatDashboardPeriod(props.filter.value, format);
  };
  const stableLabels = createMemo(() => {
    const value = props.filter.value;
    if (value === null || props.kind === "year") return [];
    const year = Number(value.slice(0, 4));
    const samples = gridCells(0).map((month) =>
      props.kind === "month"
        ? PERIODS.month.write(monthIndex(year, month + 1))
        : dashboardWeekAt(dashboardWeekOfDay(year, Math.max(2, month + 1), 1)),
    );
    return [...new Set([value, ...samples])].map((sample) => formatDashboardPeriod(sample, format));
  });
  const cells = createMemo(() =>
    period()
      .cells(page())
      .filter((index) => index >= period().min && index <= period().max),
  );
  const cellText = (index: number) =>
    props.kind === "month"
      ? format.date(new Date(Date.UTC(Math.floor(index / 12), index % 12, 15)), { month: "short", timeZone: "UTC" })
      : String(index);
  const weekDays = (index: number) => WEEK_DAYS.map((day) => new Date(dashboardWeekStart(index) + day * DAY_MS));
  const pageTitle = () => {
    if (props.kind === "month") return String(Math.floor(page() / 12));
    if (props.kind === "year") return `${page()}–${page() + PAGE_SIZE - 1}`;
    return format.date(new Date(Date.UTC(Math.floor(page() / 12), page() % 12, 15)), {
      month: "long",
      year: "numeric",
      timeZone: "UTC",
    });
  };
  const knowsPeriods = () => known().size >= 2;
  const hasData = (index: number) => known().has(period().write(index));
  const tabStop = () => (cells().includes(cursor()) ? cursor() : cells()[0]);
  const focusCell = (index: number) =>
    grid?.querySelector<HTMLElement>(`[data-period="${period().write(index)}"]`)?.focus({ preventScroll: true });
  createEffect(open, (isOpen) => {
    if (!isOpen) return;
    const frame = requestAnimationFrame(() => {
      const target = untrack(tabStop);
      if (target !== undefined) focusCell(target);
    });
    return () => cancelAnimationFrame(frame);
  });

  const changeOpen = (next: boolean) => {
    if (next) {
      const start = openAt();
      setCursor(start);
      setPage(period().pageOf(start));
    }
    setOpen(next);
  };
  const turnedPage = (direction: number) => clamp(period().turn(page(), direction), period().minPage, period().maxPage);
  const turnPage = (direction: number) => setPage(turnedPage(direction));
  const choose = (value: string | null) => {
    props.onSet(value);
    setOpen(false);
    trigger?.focus({ preventScroll: true });
  };
  const step = (delta: number) => {
    const value = props.filter.value;
    if (value !== null) props.onSet(period().step(value, delta));
  };
  const moveCursor = (event: KeyboardEvent & { currentTarget: HTMLElement }) => {
    const from = tabStop();
    if (from === undefined) return;
    const forward = getComputedStyle(event.currentTarget).direction === "rtl" ? -1 : 1;
    const { columns, min, max } = period();
    const turn = event.key === "PageUp" ? -1 : event.key === "PageDown" ? 1 : 0;
    const moves: Readonly<Record<string, number>> = {
      ArrowUp: -columns,
      ArrowDown: columns,
      ...(columns > 1 ? { ArrowLeft: -forward, ArrowRight: forward } : {}),
    };
    const move = moves[event.key];
    if (turn === 0 && move === undefined) return;
    event.preventDefault();
    const target = turn === 0 ? from + (move ?? 0) : period().cells(turnedPage(turn))[cells().indexOf(from)];
    const next = clamp(target ?? from, min, max);
    flush(() => {
      setCursor(next);
      if (turn !== 0) turnPage(turn);
      else if (!cells().includes(next)) turnPage(Math.sign(next - from));
    });
    focusCell(next);
  };

  return (
    <Popover.Root open={open()} onOpenChange={changeOpen} placement="bottom-start" gutter={6}>
      <Popover.Anchor class="dashboard-filter-pill" data-active={active() ? "" : undefined}>
        <Popover.Trigger
          as={Button}
          ref={(element: HTMLElement) => {
            trigger = element;
          }}
          variant="ghost"
          size="xs"
          class="dashboard-filter-trigger"
          disabled={!props.canChange}
          aria-label={`${props.filter.label}: ${shown()}`}
        >
          <Show when={!active() || !defaultLabel()}>
            <span class="dashboard-filter-label">{props.filter.label}</span>
          </Show>
          <Show when={active()} fallback={<ChevronDown aria-hidden="true" />}>
            <span class="dashboard-filter-value">
              <Show when={stableLabels().length > 0} fallback={shown()}>
                <StableLabel labels={stableLabels()} active={Math.max(0, stableLabels().indexOf(shown()))} />
              </Show>
            </span>
          </Show>
        </Popover.Trigger>
        <Show when={props.canChange && active()}>
          <div class="dashboard-filter-steps">
            <IconButton
              variant="ghost"
              size="icon-xs"
              class="dashboard-filter-step"
              label={t("dashboard.filters.previous", { label: props.filter.label })}
              onClick={() => step(-1)}
            >
              <ChevronLeft aria-hidden="true" />
            </IconButton>
            <IconButton
              variant="ghost"
              size="icon-xs"
              class="dashboard-filter-step"
              label={t("dashboard.filters.next", { label: props.filter.label })}
              onClick={() => step(1)}
            >
              <ChevronRight aria-hidden="true" />
            </IconButton>
          </div>
        </Show>
      </Popover.Anchor>
      <Popover.Portal>
        <Popover.Content class="ui-popover-menu-surface dashboard-filter-popover" aria-label={props.filter.label}>
          <div class="dashboard-picker-header">
            <span class="dashboard-picker-title" aria-live="polite">
              {pageTitle()}
            </span>
            <IconButton
              variant="ghost"
              size="icon-xs"
              class="dashboard-picker-page"
              label={t("dashboard.filters.previous", { label: t(period().pageLabel) })}
              disabled={page() <= period().minPage}
              onClick={() => turnPage(-1)}
            >
              <ChevronLeft aria-hidden="true" />
            </IconButton>
            <IconButton
              variant="ghost"
              size="icon-xs"
              class="dashboard-picker-page"
              label={t("dashboard.filters.next", { label: t(period().pageLabel) })}
              disabled={page() >= period().maxPage}
              onClick={() => turnPage(1)}
            >
              <ChevronRight aria-hidden="true" />
            </IconButton>
          </div>
          <Show when={props.kind === "week"}>
            <div class="dashboard-picker-weekdays" aria-hidden="true">
              <For each={weekDays(0)}>
                {(day) => <span>{format.date(day, { weekday: "narrow", timeZone: "UTC" })}</span>}
              </For>
            </div>
          </Show>
          <fieldset
            class="dashboard-picker-grid"
            data-kind={props.kind}
            aria-label={props.filter.label}
            ref={(element) => {
              grid = element;
            }}
            onKeyDown={moveCursor}
          >
            <For each={cells()}>
              {(index) => {
                const key = () => period().write(index);
                const selected = () => props.filter.value === key();
                return (
                  <Button
                    type="button"
                    variant="ghost"
                    size="xs"
                    class="dashboard-picker-cell"
                    data-period={key()}
                    data-selected={selected() ? "" : undefined}
                    data-known={knowsPeriods() && hasData(index) ? "" : undefined}
                    data-empty={knowsPeriods() && !hasData(index) ? "" : undefined}
                    tabindex={tabStop() === index ? 0 : -1}
                    aria-label={props.kind === "week" ? formatDashboardPeriod(key(), format) : undefined}
                    aria-pressed={selected() ? "true" : "false"}
                    aria-current={period().current() === key() ? "date" : undefined}
                    onClick={() => choose(key())}
                  >
                    <Show when={props.kind === "week"} fallback={cellText(index)}>
                      <For each={weekDays(index)}>
                        {(day) => (
                          <span data-outside={day.getUTCMonth() === page() % 12 ? undefined : ""}>
                            {format.date(day, { day: "numeric", timeZone: "UTC" })}
                          </span>
                        )}
                      </For>
                    </Show>
                  </Button>
                );
              }}
            </For>
          </fieldset>
          <div class="dashboard-picker-footer">
            <Button
              variant="ghost"
              size="xs"
              class="dashboard-picker-shortcut"
              onClick={() => choose(period().current())}
            >
              {t(period().nowLabel)}
            </Button>
            <Show when={active()}>
              <Button variant="ghost" size="xs" class="dashboard-picker-shortcut" onClick={() => choose(null)}>
                {t("dashboard.filters.all")}
              </Button>
            </Show>
          </div>
        </Popover.Content>
      </Popover.Portal>
    </Popover.Root>
  );
}

function SelectFilterControl(props: FilterControlProps) {
  const { t } = useText();
  const active = () => props.filter.value !== null;
  const shown = () => {
    const value = props.filter.value;
    if (value === null) return t("dashboard.filters.all");
    return props.filter.options?.find((option) => option.value === value)?.label ?? value;
  };
  return (
    <div class="dashboard-filter-pill" data-active={active() ? "" : undefined}>
      <DropdownMenu.Root placement="bottom-start" gutter={6}>
        <DropdownMenu.Trigger
          as={Button}
          variant="ghost"
          size="xs"
          class="dashboard-filter-trigger"
          disabled={!props.canChange}
          aria-label={`${props.filter.label}: ${shown()}`}
        >
          <span class="dashboard-filter-label">{props.filter.label}</span>
          <Show when={active()}>
            <span class="dashboard-filter-value">{shown()}</span>
          </Show>
          <ChevronDown aria-hidden="true" />
        </DropdownMenu.Trigger>
        <DropdownMenu.Portal>
          <DropdownMenu.Content class="dashboard-filter-menu" aria-label={props.filter.label}>
            <DropdownMenu.RadioGroup value={props.filter.value ?? ""}>
              <DropdownMenu.RadioItem value="" closeOnSelect onSelect={() => props.onSet(null)}>
                <MenuMark on={!active()} />
                <span>{t("dashboard.filters.all")}</span>
              </DropdownMenu.RadioItem>
              <For each={props.filter.options ?? []}>
                {(option) => (
                  <DropdownMenu.RadioItem value={option.value} closeOnSelect onSelect={() => props.onSet(option.value)}>
                    <MenuMark on={props.filter.value === option.value} />
                    <span>{option.label ?? option.value}</span>
                  </DropdownMenu.RadioItem>
                )}
              </For>
            </DropdownMenu.RadioGroup>
          </DropdownMenu.Content>
        </DropdownMenu.Portal>
      </DropdownMenu.Root>
    </div>
  );
}

export function DashboardFilterBar(props: {
  control: DashboardFiltersControl;
  tabId: string | null;
  canChange: boolean;
  periods: readonly string[];
}) {
  const { t } = useText();
  const scoped = createMemo(() => {
    const scope = props.tabId ?? undefined;
    return orderDashboardFilters(props.control.filters.filter((filter) => filter.tabId === scope));
  });
  const visible = () => (props.canChange ? scoped() : scoped().filter((filter) => filter.value !== null));
  const activeValue = (kind: PeriodKind) =>
    scoped().find((filter) => filter.kind === kind && filter.value !== null)?.value ?? null;
  const scopeFor = (kind: PeriodKind) => {
    if (kind === "year") return null;
    return (kind === "week" ? activeValue("month") : null) ?? activeValue("year");
  };
  const set = (filter: DashboardFilter, value: string | null) => {
    for (const change of dashboardFilterChanges(scoped(), filter, value))
      props.control.onSet(change.filterId, change.value);
  };
  return (
    <Show when={visible().length > 0}>
      <section class="dashboard-filters" aria-label={t("dashboard.filters.bar")}>
        <For each={visible()} keyed={(filter) => filter.id}>
          {(filter) => {
            const change = (value: string | null) => set(filter(), value);
            const periodKind = () => {
              const kind = filter().kind;
              return kind === "select" ? undefined : kind;
            };
            return (
              <Show
                when={periodKind()}
                fallback={<SelectFilterControl filter={filter()} canChange={props.canChange} onSet={change} />}
              >
                {(kind) => (
                  <PeriodFilterControl
                    kind={kind()}
                    filter={filter()}
                    canChange={props.canChange}
                    scope={scopeFor(kind())}
                    periods={props.periods}
                    onSet={change}
                  />
                )}
              </Show>
            );
          }}
        </For>
        <Show when={props.canChange && scoped().some((filter) => filter.value !== null)}>
          <Button
            variant="ghost"
            size="xs"
            class="dashboard-filter-reset"
            onClick={() => props.control.onClear(props.tabId)}
          >
            {t("dashboard.filters.reset")}
          </Button>
        </Show>
      </section>
    </Show>
  );
}
