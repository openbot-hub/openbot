import type { ChatChartCell, ChatChartRow, ChatChartSpec, ChatChartView } from "./chat-chart";
import {
  dashboardWeekAt,
  dashboardWeekEnd,
  dashboardWeekIndex,
  dashboardWeekInYear,
  dashboardWeekMonth,
  dashboardWeekOfDay,
  dashboardWeekStart,
  MAX_DASHBOARD_WEEK,
  MIN_DASHBOARD_WEEK,
} from "./dashboard-weeks";
import type { DashboardFilter, DashboardFilterOption } from "./ipc-dashboard";

const ISO_YEAR_MONTH = /^((?:19\d{2}|[2-9]\d{3}))[-/](0[1-9]|1[0-2])(?:[-/](\d{2})(?:[T\s].*)?)?$/u;
const YEAR_ONLY = /^((?:19|20)\d{2})$/u;
const MONTH_NAME_YEAR =
  /^(jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|jun(?:e)?|jul(?:y)?|aug(?:ust)?|sep(?:t(?:ember)?)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)(?:\s+|[-/])((?:19|20)\d{2})$/iu;
const YEAR_MONTH_NAME =
  /^((?:19|20)\d{2})(?:\s+|[-/])(jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|jun(?:e)?|jul(?:y)?|aug(?:ust)?|sep(?:t(?:ember)?)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)$/iu;

const PERIOD_SKIP_TYPES: ReadonlySet<ChatChartSpec["type"]> = new Set(["scatter", "gauge", "sankey"]);

const MONTH_INDEX: Readonly<Record<string, number>> = {
  jan: 1,
  feb: 2,
  mar: 3,
  apr: 4,
  may: 5,
  jun: 6,
  jul: 7,
  aug: 8,
  sep: 9,
  oct: 10,
  nov: 11,
  dec: 12,
};

interface ParsedPeriod {
  year?: number;
  month?: number;
  day?: number;
  week?: number;
}

function monthFromWord(word: string): number | undefined {
  return MONTH_INDEX[word.slice(0, 3).toLowerCase()];
}

function parseCellPeriod(cell: ChatChartCell | undefined): ParsedPeriod | null {
  if (typeof cell !== "string") return null;
  const text = cell.trim();
  if (text === "") return null;
  const iso = ISO_YEAR_MONTH.exec(text);
  if (iso?.[1] && iso[2]) {
    const day = iso[3] ? Number(iso[3]) : undefined;
    return { year: Number(iso[1]), month: Number(iso[2]), ...(day === undefined ? {} : { day }) };
  }
  const week = dashboardWeekIndex(text);
  if (week !== null) return { ...dashboardWeekMonth(week), week };
  const yearOnly = YEAR_ONLY.exec(text);
  if (yearOnly?.[1]) return { year: Number(yearOnly[1]) };
  const monthYear = MONTH_NAME_YEAR.exec(text);
  if (monthYear?.[1] && monthYear[2]) {
    const month = monthFromWord(monthYear[1]);
    return month === undefined ? null : { year: Number(monthYear[2]), month };
  }
  const yearMonth = YEAR_MONTH_NAME.exec(text);
  if (yearMonth?.[1] && yearMonth[2]) {
    const month = monthFromWord(yearMonth[2]);
    return month === undefined ? null : { year: Number(yearMonth[1]), month };
  }
  return null;
}

function periodWeek(period: ParsedPeriod | null): number | null {
  if (period?.week !== undefined) return period.week;
  if (period?.year === undefined || period.month === undefined || period.day === undefined) return null;
  return dashboardWeekOfDay(period.year, period.month, period.day);
}

const WEEK_MS = 7 * 86_400_000;

function datedWeekly(rows: readonly ChatChartRow[]): boolean {
  const days = rows.map((row) => {
    const period = parseCellPeriod(row[0]);
    return period?.day === undefined ? null : periodStartMs(period);
  });
  const starts = days.filter((day): day is number => day !== null).sort((left, right) => left - right);
  if (starts.length < 2 || starts.length !== days.length) return false;
  const gaps = starts.slice(1).map((day, index) => day - (starts[index] ?? day));
  return gaps.includes(WEEK_MS) && gaps.every((gap) => gap > 0 && gap % WEEK_MS === 0);
}

function hasWeeklyDates(spec: ChatChartSpec): boolean {
  return [spec, ...(spec.views ?? [])].every(({ rows }) => datedWeekly(rows));
}

function rowCalendarPeriod(row: ChatChartRow, weekly: boolean): ParsedPeriod | null {
  const period = parseCellPeriod(row[0]);
  const week = weekly ? periodWeek(period) : null;
  return week === null ? period : { ...period, ...dashboardWeekMonth(week) };
}

function periodStartMs(period: ParsedPeriod): number | null {
  if (period.week !== undefined) return dashboardWeekStart(period.week);
  if (period.year === undefined) return null;
  return Date.UTC(period.year, (period.month ?? 1) - 1, period.day ?? 1);
}

function periodEndMs(period: ParsedPeriod): number | null {
  if (period.week !== undefined) return dashboardWeekEnd(period.week);
  if (period.year === undefined) return null;
  if (period.day !== undefined && period.month !== undefined)
    return Date.UTC(period.year, period.month - 1, period.day, 23, 59, 59, 999);
  if (period.month !== undefined) return Date.UTC(period.year, period.month, 0, 23, 59, 59, 999);
  return Date.UTC(period.year, 11, 31, 23, 59, 59, 999);
}

function parseTargetMonth(value: string): { year: number; month: number } | null {
  const match = /^(19\d{2}|[2-9]\d{3})-(0[1-9]|1[0-2])$/u.exec(value);
  return match?.[1] && match[2] ? { year: Number(match[1]), month: Number(match[2]) } : null;
}

function parseTargetDay(value: string): Date | null {
  const match = /^((?:19\d{2}|[2-9]\d{3})-(?:0[1-9]|1[0-2]))-(\d{2})$/u.exec(value);
  if (!match) return null;
  const day = new Date(`${value}T00:00:00Z`);
  return Number.isFinite(day.getTime()) && day.getUTCDate() === Number(match[2]) ? day : null;
}

function parseTargetYear(value: string): number | null {
  return /^(?:19\d{2}|[2-9]\d{3})$/u.test(value) ? Number(value) : null;
}

function ganttRowOverlaps(row: ChatChartRow, targetStart: number, targetEnd: number): boolean | null {
  const start = parseCellPeriod(row[1]);
  const end = parseCellPeriod(row[2]);
  const startMs = start ? periodStartMs(start) : null;
  const endMs = end ? periodEndMs(end) : null;
  if (startMs === null || endMs === null) return null;
  return startMs <= targetEnd && endMs >= targetStart;
}

function rowPeriodMatchesWeek(spec: ChatChartSpec, row: ChatChartRow, target: number): boolean | null {
  if (PERIOD_SKIP_TYPES.has(spec.type)) return null;
  if (spec.type === "gantt") return ganttRowOverlaps(row, dashboardWeekStart(target), dashboardWeekEnd(target));
  const week = periodWeek(parseCellPeriod(row[0]));
  return week === null ? null : week === target;
}

function rowPeriodMatchesMonth(
  spec: ChatChartSpec,
  row: ChatChartRow,
  target: { year: number; month: number },
  weekly: boolean,
): boolean | null {
  if (PERIOD_SKIP_TYPES.has(spec.type)) return null;
  if (spec.type === "gantt")
    return ganttRowOverlaps(
      row,
      Date.UTC(target.year, target.month - 1, 1),
      Date.UTC(target.year, target.month, 0, 23, 59, 59, 999),
    );
  const period = rowCalendarPeriod(row, weekly);
  if (!period || period.month === undefined || period.year === undefined) return null;
  return period.year === target.year && period.month === target.month;
}

function rowPeriodMatchesYear(
  spec: ChatChartSpec,
  row: ChatChartRow,
  targetYear: number,
  weekly: boolean,
): boolean | null {
  if (PERIOD_SKIP_TYPES.has(spec.type)) return null;
  if (spec.type === "gantt") {
    const start = parseCellPeriod(row[1]);
    const end = parseCellPeriod(row[2]);
    if (start?.year === undefined || end?.year === undefined) return null;
    return start.year <= targetYear && end.year >= targetYear;
  }
  const period = rowCalendarPeriod(row, weekly);
  if (!period || period.year === undefined) return null;
  return period.year === targetYear;
}

function normalizedText(cell: ChatChartCell | undefined): string {
  return cell === null || cell === undefined ? "" : String(cell).trim().toLowerCase();
}

interface RowMeta {
  plot?: ChatChartSpec["plot"] | undefined;
  markers?: ChatChartSpec["markers"] | undefined;
  forecastAfter?: number | undefined;
}

function remapRowIndices(
  rows: readonly ChatChartRow[],
  kept: readonly number[],
  spec: RowMeta,
): Pick<ChatChartSpec, "rows" | "plot" | "markers" | "forecastAfter"> {
  const indexMap = new Map<number, number>();
  const nextRows: ChatChartRow[] = [];
  for (let newIndex = 0; newIndex < kept.length; newIndex += 1) {
    const oldIndex = kept[newIndex];
    if (oldIndex === undefined) continue;
    const row = rows[oldIndex];
    if (row === undefined) continue;
    indexMap.set(oldIndex, nextRows.length);
    nextRows.push(row);
  }
  let plot = spec.plot;
  if (plot?.kind === "waterfall")
    plot = {
      kind: "waterfall",
      intervals: kept.flatMap((index) =>
        plot?.kind === "waterfall" && plot.intervals[index] ? [plot.intervals[index]] : [],
      ),
    };
  else if (plot?.kind === "boxplot")
    plot = {
      kind: "boxplot",
      intervals: kept.flatMap((index) =>
        plot?.kind === "boxplot" && plot.intervals[index] ? [plot.intervals[index]] : [],
      ),
    };
  const markers = spec.markers?.flatMap((marker) => {
    const row = indexMap.get(marker.row);
    return row === undefined ? [] : [{ row, label: marker.label }];
  });
  let forecastAfter: number | undefined;
  if (spec.forecastAfter !== undefined && nextRows.length > 0) {
    let lastObserved = -1;
    let hasForecast = false;
    for (let index = 0; index < kept.length; index += 1) {
      const oldIndex = kept[index];
      if (oldIndex === undefined) continue;
      if (oldIndex <= spec.forecastAfter) lastObserved = index;
      else hasForecast = true;
    }
    if (hasForecast) forecastAfter = lastObserved;
  }
  return {
    rows: nextRows,
    ...(plot === undefined ? {} : { plot }),
    ...(markers && markers.length > 0 ? { markers } : {}),
    ...(forecastAfter === undefined ? {} : { forecastAfter }),
  };
}

function applyRowFilter(
  rows: readonly ChatChartRow[],
  meta: RowMeta,
  test: (row: ChatChartRow) => boolean | null,
): Pick<ChatChartSpec, "rows" | "plot" | "markers" | "forecastAfter"> | null {
  let applicable = false;
  const kept: number[] = [];
  rows.forEach((row, index) => {
    const matched = test(row);
    if (matched !== null) applicable = true;
    if (matched === true) kept.push(index);
  });
  return applicable ? remapRowIndices(rows, kept, meta) : null;
}

function canProjectSeries(spec: ChatChartSpec): boolean {
  if (spec.type !== "line" && spec.type !== "area" && spec.type !== "bar" && spec.type !== "radar") return false;
  const kind = spec.plot?.kind;
  return kind === undefined || kind === "composed" || kind === "lollipop";
}

interface SelectNames {
  known: (name: string) => boolean;
  selected: (name: string) => boolean;
}

function selectNames(filter: DashboardFilter): SelectNames | null {
  if (filter.kind !== "select" || filter.value === null || !filter.options?.length) return null;
  const names = (options: readonly DashboardFilterOption[]) =>
    new Set(options.flatMap((option) => [option.value, option.label ?? option.value]).map(normalizedText));
  const known = names(filter.options);
  const selected = names(filter.options.filter((option) => option.value === filter.value));
  return { known: (name) => known.has(name), selected: (name) => selected.has(name) };
}

function applySelectSeriesFilter(spec: ChatChartSpec, names: SelectNames): { spec: ChatChartSpec; changed: boolean } {
  if (!canProjectSeries(spec)) return { spec, changed: false };
  const series = spec.columns.slice(1).map(normalizedText);
  if (!series.some(names.known)) return { spec, changed: false };
  const keptSeriesIndices = series.flatMap((name, index) => (names.selected(name) ? [index] : []));
  const keepCols = [0, ...keptSeriesIndices.map((index) => index + 1)];
  const project = <T extends RowMeta & { rows: readonly ChatChartRow[] }>(part: T): T => {
    if (keptSeriesIndices.length === 0) return { ...part, rows: [] };
    const { plot } = part;
    return {
      ...part,
      rows: part.rows.map((row) => keepCols.map((col) => row[col] ?? null)),
      ...(plot?.kind === "composed"
        ? { plot: { kind: "composed", marks: keptSeriesIndices.map((index) => plot.marks[index] ?? "bar") } }
        : {}),
    };
  };
  return {
    changed: true,
    spec: {
      ...project(spec),
      columns: keepCols.map((col) => spec.columns[col] ?? ""),
      ...(spec.views ? { views: spec.views.map(project) } : {}),
    },
  };
}

type RowTest = (row: ChatChartRow) => boolean | null;

function periodTest(spec: ChatChartSpec, filter: DashboardFilter, weekly: boolean): RowTest | null {
  if (filter.value === null) return null;
  if (filter.kind === "week") {
    const target = dashboardWeekIndex(filter.value);
    return target === null ? null : (row) => rowPeriodMatchesWeek(spec, row, target);
  }
  if (filter.kind === "month") {
    const target = parseTargetMonth(filter.value);
    return target ? (row) => rowPeriodMatchesMonth(spec, row, target, weekly) : null;
  }
  if (filter.kind === "year") {
    const target = parseTargetYear(filter.value);
    return target === null ? null : (row) => rowPeriodMatchesYear(spec, row, target, weekly);
  }
  return null;
}

function canFocusRow(spec: ChatChartSpec): boolean {
  if (spec.type === "line" || spec.type === "area") return true;
  return spec.type === "bar" && spec.plot?.kind !== "rings" && spec.plot?.kind !== "radial";
}

function rowUnit(rows: readonly ChatChartRow[], period: ParsedPeriod | null): "day" | "week" | "month" | "year" {
  if (period?.week !== undefined) return "week";
  if (period?.day === undefined) return period?.month === undefined ? "year" : "month";
  const weeks = rows.map((row) => periodWeek(parseCellPeriod(row[0])));
  return new Set(weeks).size === weeks.length ? "week" : "day";
}

function focusedPeriod(spec: ChatChartSpec, filter: DashboardFilter, weekly: boolean): string | undefined {
  const test = canFocusRow(spec) ? periodTest(spec, filter, weekly) : null;
  if (!test || spec.views?.some((view) => test([view.label]) !== null)) return undefined;
  const labels = (spec.views ?? [spec]).map(({ rows }) => {
    const matches = rows.filter((row) => test(row) === true);
    const label = matches[0]?.[0];
    if (matches.length !== 1 || rows.length < 2 || typeof label !== "string") return undefined;
    return rowUnit(rows, parseCellPeriod(label)) === filter.kind ? label : undefined;
  });
  const first = labels[0];
  return labels.every((label) => label === first) ? first : undefined;
}

function specWithViews(spec: ChatChartSpec, views: readonly ChatChartView[]): ChatChartSpec {
  const first = views[0];
  const { plot: _plot, markers: _markers, forecastAfter: _forecastAfter, ...base } = spec;
  return {
    ...base,
    rows: first?.rows ?? [],
    ...(first?.plot === undefined ? {} : { plot: first.plot }),
    ...(first?.markers === undefined ? {} : { markers: first.markers }),
    ...(first?.forecastAfter === undefined ? {} : { forecastAfter: first.forecastAfter }),
    views,
  };
}

function applySingleFilter(
  spec: ChatChartSpec,
  filter: DashboardFilter,
  weekly: boolean,
): { spec: ChatChartSpec; changed: boolean } {
  if (filter.value === null) return { spec, changed: false };
  let test = periodTest(spec, filter, weekly);
  const names = selectNames(filter);
  if (names) {
    const col = spec.type === "scatter" ? 2 : spec.type === "gantt" ? 3 : 0;
    const listed = [spec, ...(spec.views ?? [])].some(({ rows }) =>
      rows.some((row) => names.known(normalizedText(row[col]))),
    );
    if (!listed) return applySelectSeriesFilter(spec, names);
    test = (row) => {
      const value = normalizedText(row[col]);
      return value === "" ? null : names.selected(value);
    };
  }
  if (!test) return { spec, changed: false };
  if (spec.views) {
    let viewLabelApplicable = false;
    const keptByLabel: ChatChartView[] = [];
    for (const view of spec.views) {
      const matched = test([view.label]);
      if (matched !== null) viewLabelApplicable = true;
      if (matched === true) keptByLabel.push(view);
    }
    if (viewLabelApplicable) {
      return { changed: true, spec: specWithViews(spec, keptByLabel) };
    }
  }
  const main = applyRowFilter(spec.rows, spec, test);
  let viewsChanged = false;
  const views = spec.views?.map((view): ChatChartView => {
    const filtered = applyRowFilter(view.rows, view, test);
    if (!filtered) return view;
    viewsChanged = true;
    return { label: view.label, ...filtered };
  });
  if (!main && !viewsChanged) return { spec, changed: false };
  const { plot: _plot, markers: _markers, forecastAfter: _forecastAfter, ...base } = spec;
  return {
    changed: true,
    spec: { ...(main ? { ...base, ...main } : spec), ...(views === undefined ? {} : { views }) },
  };
}

export interface FilteredDashboardChart {
  spec: ChatChartSpec | null;
  filtered: boolean;
  empty: boolean;
  palette?: readonly string[];
  focus?: string;
}

function uniqueNames(cells: readonly (ChatChartCell | undefined)[]): string[] {
  return [...new Set(cells.map((cell) => (typeof cell === "string" ? cell.trim() : "")).filter((name) => name !== ""))];
}

function chartColorNames(spec: ChatChartSpec): string[] {
  if (spec.type === "scatter") return uniqueNames(spec.rows.map((row) => row[2]));
  if (spec.type === "gantt") return uniqueNames(spec.rows.map((row) => row[3]));
  if (spec.type === "pie" || spec.plot?.kind === "rings") return uniqueNames(spec.rows.map((row) => row[0]));
  return spec.columns.slice(1);
}

function monthKey(year: number, month: number): string {
  return `${year}-${String(month).padStart(2, "0")}`;
}

function weekMonthKey(week: number): string {
  const { year, month } = dashboardWeekMonth(week);
  return monthKey(year, month);
}

export function dashboardChartPeriods(spec: ChatChartSpec): string[] {
  if (PERIOD_SKIP_TYPES.has(spec.type) || spec.type === "gantt") return [];
  const rows = [...spec.rows, ...(spec.views?.flatMap((view) => view.rows) ?? [])];
  const weekly = hasWeeklyDates(spec);
  const periods = rows.flatMap((row) => {
    const period = rowCalendarPeriod(row, weekly);
    if (period?.year === undefined) return [];
    if (period.month === undefined) return [`${period.year}`];
    const week = periodWeek(period);
    return [monthKey(period.year, period.month), ...(week === null ? [] : [dashboardWeekAt(week)])];
  });
  return [...new Set(periods)];
}

const FILTER_ORDER: Readonly<Record<DashboardFilter["kind"], number>> = {
  week: 0,
  month: 1,
  year: 2,
  select: 3,
};

export function orderDashboardFilters(filters: readonly DashboardFilter[]): DashboardFilter[] {
  return [...filters].sort((left, right) => FILTER_ORDER[left.kind] - FILTER_ORDER[right.kind]);
}

export function dashboardFilterChanges(
  filters: readonly DashboardFilter[],
  filter: DashboardFilter,
  value: string | null,
): { filterId: string; value: string | null }[] {
  const change = { filterId: filter.id, value };
  if (value === null || filter.kind === "select") return [change];
  const only = (kind: DashboardFilter["kind"]) => {
    const matches = filters.filter((entry) => entry.kind === kind);
    return matches.length === 1 ? matches[0] : undefined;
  };
  if (!only(filter.kind)) return [change];
  const week = only("week");
  const month = only("month");
  const year = only("year");
  const index = dashboardWeekIndex((filter.kind === "week" ? value : week?.value) ?? "");
  const wantedYear = value.slice(0, 4);
  const linked: { filter: DashboardFilter | undefined; value: string | null }[] = [];
  if (filter.kind === "week") {
    if (index !== null) linked.push({ filter: month, value: weekMonthKey(index) });
    linked.push({ filter: year, value: wantedYear });
  } else if (filter.kind === "month") {
    linked.push({ filter: year, value: wantedYear });
    linked.push({
      filter: week,
      value: index !== null && weekMonthKey(index) === value ? (week?.value ?? null) : null,
    });
  } else {
    const wantedMonth = month?.value ? `${wantedYear}${month.value.slice(4)}` : null;
    const nextWeek = index === null ? null : dashboardWeekInYear(index, Number(wantedYear));
    const fits = nextWeek !== null && (wantedMonth === null || weekMonthKey(nextWeek) === wantedMonth);
    linked.push(
      { filter: month, value: wantedMonth },
      { filter: week, value: fits ? dashboardWeekAt(nextWeek) : null },
    );
  }
  return [
    change,
    ...linked.flatMap((next) =>
      !next.filter || next.filter.value === null || next.filter.value === next.value
        ? []
        : [{ filterId: next.filter.id, value: next.value }],
    ),
  ];
}

function weekCoversFilter(week: number, filter: DashboardFilter): boolean {
  const month = weekMonthKey(week);
  return (
    (filter.kind === "month" && filter.value === month) ||
    (filter.kind === "year" && filter.value === month.slice(0, 4))
  );
}

function wholeWeekFilters(
  spec: ChatChartSpec,
  filters: readonly DashboardFilter[],
  focus: boolean,
  weekly: boolean,
): readonly DashboardFilter[] {
  const filter = filters.find((entry) => entry.kind === "week" && entry.value !== null);
  const week = filter?.value ? dashboardWeekIndex(filter.value) : null;
  if (!filter || week === null) return filters;
  const focused = focus ? focusedPeriod(spec, filter, weekly) : undefined;
  if (focused !== undefined)
    return filters.filter(
      (entry) => !weekCoversFilter(week, entry) || periodTest(spec, entry, weekly)?.([focused]) !== false,
    );
  const test = periodTest(spec, filter, weekly);
  const applies = [spec, ...(spec.views ?? [])].some(({ rows }) => rows.some((row) => test?.(row) != null));
  return applies ? filters.filter((entry) => !weekCoversFilter(week, entry)) : filters;
}

export function filterDashboardChart(
  spec: ChatChartSpec | null,
  filters: readonly DashboardFilter[],
  options: { focus?: boolean } = {},
): FilteredDashboardChart {
  if (!spec || filters.length === 0) return { spec, filtered: false, empty: false };
  let current = spec;
  let changed = false;
  const focused = new Set<string>();
  const weekly = hasWeeklyDates(spec);
  for (const filter of wholeWeekFilters(spec, filters, options.focus === true, weekly)) {
    if (filter.value === null) continue;
    const period = options.focus ? focusedPeriod(current, filter, weekly) : undefined;
    if (period !== undefined) {
      focused.add(period);
      changed = true;
      continue;
    }
    const next = applySingleFilter(current, filter, weekly);
    if (next.changed) {
      current = next.spec;
      changed = true;
    }
  }
  if (!changed) return { spec, filtered: false, empty: false };
  const [focus] = focused;
  const shown = current.views ?? [current];
  if (focused.size > 1 || (focus !== undefined && !shown.every(({ rows }) => rows.some((row) => row[0] === focus))))
    return { spec: null, filtered: true, empty: true };
  const palette = chartColorNames(spec);
  const focusField = focus === undefined ? {} : { focus };
  const minRows = current.type === "radar" ? 3 : 1;
  if (current.views) {
    const views = current.views.filter((view) => view.rows.length >= minRows);
    if (views.length === 0) return { spec: null, filtered: true, empty: true };
    return {
      spec: specWithViews(current, views),
      filtered: true,
      empty: false,
      palette,
      ...focusField,
    };
  }
  return current.rows.length >= minRows
    ? { spec: current, filtered: true, empty: false, palette, ...focusField }
    : { spec: null, filtered: true, empty: true };
}

export function currentDashboardWeek(now: Date = new Date()): string {
  return dashboardWeekAt(dashboardWeekOfDay(now.getFullYear(), now.getMonth() + 1, now.getDate()));
}

export function currentDashboardMonth(now: Date = new Date()): string {
  return monthKey(now.getFullYear(), now.getMonth() + 1);
}

export function currentDashboardYear(now: Date = new Date()): string {
  return String(now.getFullYear());
}

const MIN_MONTH_INDEX = 1900 * 12;
const MAX_MONTH_INDEX = 9999 * 12 + 11;

export function stepDashboardWeek(value: string | null, delta: number, now: Date = new Date()): string {
  const base = (value ? dashboardWeekIndex(value) : null) ?? dashboardWeekIndex(currentDashboardWeek(now)) ?? 0;
  return dashboardWeekAt(Math.min(MAX_DASHBOARD_WEEK, Math.max(MIN_DASHBOARD_WEEK, base + delta)));
}

export function stepDashboardMonth(value: string | null, delta: number, now: Date = new Date()): string {
  const base = value ? parseTargetMonth(value) : null;
  const year = base ? base.year : now.getFullYear();
  const month = base ? base.month : now.getMonth() + 1;
  const total = Math.min(MAX_MONTH_INDEX, Math.max(MIN_MONTH_INDEX, year * 12 + (month - 1) + delta));
  const nextYear = Math.floor(total / 12);
  const nextMonth = (total % 12) + 1;
  return `${String(nextYear).padStart(4, "0")}-${String(nextMonth).padStart(2, "0")}`;
}

export function stepDashboardYear(value: string | null, delta: number, now: Date = new Date()): string {
  const base = value ? parseTargetYear(value) : null;
  const year = base ?? now.getFullYear();
  return String(Math.min(9999, Math.max(1900, year + delta)));
}

export interface DashboardDateFormat {
  date: (date: Date, options?: Intl.DateTimeFormatOptions) => string;
  dateRange: (from: Date, to: Date, options?: Intl.DateTimeFormatOptions) => string;
}

export function formatDashboardPeriod(value: string, format: DashboardDateFormat): string {
  const week = dashboardWeekIndex(value);
  if (week !== null)
    return format.dateRange(new Date(dashboardWeekStart(week)), new Date(dashboardWeekEnd(week)), {
      month: "short",
      day: "numeric",
      year: "numeric",
      timeZone: "UTC",
    });
  const day = parseTargetDay(value);
  if (day) return format.date(day, { month: "short", day: "numeric", year: "numeric", timeZone: "UTC" });
  const month = parseTargetMonth(value);
  if (!month) return value;
  return format.date(new Date(Date.UTC(month.year, month.month - 1, 15)), {
    month: "short",
    year: "numeric",
    timeZone: "UTC",
  });
}

export function formatDashboardPeriodTick(value: string, format: DashboardDateFormat): string {
  const week = dashboardWeekIndex(value);
  const day = week === null ? parseTargetDay(value) : new Date(dashboardWeekStart(week));
  if (!day) return formatDashboardPeriod(value, format);
  return format.date(day, { month: "short", day: "numeric", timeZone: "UTC" });
}

const PERIOD_IN_TEXT = /(?<=^|[\s(])(?:19\d{2}|2\d{3})-(?:0[1-9]|1[0-2]|W[0-5]\d)(?=$|[\s),.:;])/gu;

export function formatDashboardPeriodsIn(text: string, format: DashboardDateFormat): string {
  return text.replace(PERIOD_IN_TEXT, (period) => formatDashboardPeriod(period, format));
}
