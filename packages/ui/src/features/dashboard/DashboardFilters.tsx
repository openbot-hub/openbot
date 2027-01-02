import {
  currentDashboardMonth,
  currentDashboardYear,
  dashboardFilterChanges,
  formatDashboardMonth,
  orderDashboardFilters,
  stepDashboardMonth,
  stepDashboardYear,
} from "@openbot/contracts/dashboard-filters";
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

type PeriodKind = "month" | "year";

interface FilterControlProps {
  filter: DashboardFilter;
  canChange: boolean;
  onSet: (value: string | null) => void;
}

const KIND_LABELS = {
  month: "dashboard.filters.kind.month",
  year: "dashboard.filters.kind.year",
} as const satisfies Record<PeriodKind, AppTextKey>;

const PAGE_SIZE = 12;
const GRID_COLUMNS = 3;
const MIN_YEAR = 1900;
const MAX_YEAR = 9999;

const PERIODS = {
  month: {
    min: MIN_YEAR * 12,
    max: MAX_YEAR * 12 + 11,
    read: (key: string) => Number(key.slice(0, 4)) * 12 + Number(key.slice(5, 7)) - 1,
    write: (index: number) => `${Math.floor(index / 12)}-${String((index % 12) + 1).padStart(2, "0")}`,
    pageOf: (index: number) => index - (index % 12),
    current: () => currentDashboardMonth(),
    step: (value: string, delta: number) => stepDashboardMonth(value, delta),
  },
  year: {
    min: MIN_YEAR,
    max: MAX_YEAR,
    read: (key: string) => Number(key.slice(0, 4)),
    write: (index: number) => String(index),
    pageOf: (index: number) => Math.min(MAX_YEAR - PAGE_SIZE + 1, index - (index % 10)),
    current: () => currentDashboardYear(),
    step: (value: string, delta: number) => stepDashboardYear(value, delta),
  },
} as const;

const PERIOD_KEY_MOVES: Readonly<Record<string, number>> = {
  ArrowUp: -GRID_COLUMNS,
  ArrowDown: GRID_COLUMNS,
  PageUp: -PAGE_SIZE,
  PageDown: PAGE_SIZE,
};

function PeriodFilterControl(
  props: FilterControlProps & { kind: PeriodKind; fallbackYear: string | null; periods: readonly string[] },
) {
  const { t, format } = useText();
  const period = () => PERIODS[props.kind];
  const openAt = () => {
    if (props.filter.value !== null) return period().read(props.filter.value);
    const today = period().current();
    const wanted =
      props.kind === "month" && props.fallbackYear !== null ? `${props.fallbackYear}${today.slice(4)}` : today;
    const start = period().pageOf(period().read(wanted));
    const known = props.periods
      .filter((value) => props.kind === "year" || value.length > 4)
      .map((value) => period().read(value));
    if (props.fallbackYear !== null || known.length === 0) return period().read(wanted);
    if (known.some((index) => index >= start && index < start + PAGE_SIZE)) return period().read(wanted);
    return Math.max(...known);
  };
  const [open, setOpen] = createSignal(false);
  const [page, setPage] = createSignal(untrack(() => period().pageOf(openAt())));
  const [cursor, setCursor] = createSignal(untrack(openAt));
  let grid: HTMLFieldSetElement | undefined;
  let trigger: HTMLElement | undefined;

  const active = () => props.filter.value !== null;
  const defaultLabel = () => props.filter.label === t(KIND_LABELS[props.kind]);
  const shown = () => {
    if (props.filter.value === null) return t("dashboard.filters.all");
    return props.kind === "month" ? formatDashboardMonth(props.filter.value, format.date) : props.filter.value;
  };
  const yearMonths = createMemo(() => {
    const value = props.filter.value;
    if (value === null || props.kind !== "month") return [];
    const first = PERIODS.month.pageOf(PERIODS.month.read(value));
    return Array.from({ length: 12 }, (_, index) =>
      formatDashboardMonth(PERIODS.month.write(first + index), format.date),
    );
  });
  const cells = createMemo(() =>
    Array.from({ length: PAGE_SIZE }, (_, offset) => page() + offset).filter((index) => index <= period().max),
  );
  const cellText = (index: number) =>
    props.kind === "month"
      ? format.date(new Date(Date.UTC(Math.floor(index / 12), index % 12, 15)), { month: "short", timeZone: "UTC" })
      : String(index);
  const pageTitle = () =>
    props.kind === "month"
      ? String(Math.floor(page() / 12))
      : `${page()}–${Math.min(MAX_YEAR, page() + PAGE_SIZE - 1)}`;
  const knowsPeriods = () => props.periods.length >= 2;
  const hasData = (index: number) => {
    const key = period().write(index);
    return props.periods.some((known) => (props.kind === "month" ? known === key : known.startsWith(key)));
  };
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
  const turnPage = (direction: number) =>
    setPage((start) => {
      const last = period().pageOf(period().max);
      return Math.min(last, Math.max(period().min, start + direction * PAGE_SIZE));
    });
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
    const forward = getComputedStyle(event.currentTarget).direction === "rtl" ? -1 : 1;
    const move =
      event.key === "ArrowLeft" ? -forward : event.key === "ArrowRight" ? forward : PERIOD_KEY_MOVES[event.key];
    const from = tabStop();
    if (move === undefined || from === undefined) return;
    event.preventDefault();
    const next = Math.min(period().max, Math.max(period().min, from + move));
    flush(() => {
      setCursor(next);
      if (next < page()) turnPage(-1);
      else if (next >= page() + PAGE_SIZE) turnPage(1);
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
              <Show when={yearMonths().length > 0} fallback={shown()}>
                <StableLabel labels={yearMonths()} active={Math.max(0, yearMonths().indexOf(shown()))} />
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
              label={t("dashboard.filters.previous", { label: t("dashboard.filters.kind.year") })}
              disabled={page() <= period().min}
              onClick={() => turnPage(-1)}
            >
              <ChevronLeft aria-hidden="true" />
            </IconButton>
            <IconButton
              variant="ghost"
              size="icon-xs"
              class="dashboard-picker-page"
              label={t("dashboard.filters.next", { label: t("dashboard.filters.kind.year") })}
              disabled={page() + PAGE_SIZE > period().max}
              onClick={() => turnPage(1)}
            >
              <ChevronRight aria-hidden="true" />
            </IconButton>
          </div>
          <fieldset
            class="dashboard-picker-grid"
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
                    aria-pressed={selected() ? "true" : "false"}
                    aria-current={period().current() === key() ? "date" : undefined}
                    onClick={() => choose(key())}
                  >
                    {cellText(index)}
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
              {t(props.kind === "month" ? "dashboard.filters.thisMonth" : "dashboard.filters.thisYear")}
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
  const activeYear = () => scoped().find((filter) => filter.kind === "year" && filter.value !== null)?.value ?? null;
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
                    fallbackYear={activeYear()}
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
