import type { ChatChartCell, ChatChartRow, ChatChartSpec, ChatChartView } from "./chat-chart";
import type { DashboardFilter } from "./ipc-dashboard";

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

function periodStartMs(period: ParsedPeriod): number | null {
  if (period.year === undefined) return null;
  return Date.UTC(period.year, (period.month ?? 1) - 1, period.day ?? 1);
}

function periodEndMs(period: ParsedPeriod): number | null {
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

function parseTargetYear(value: string): number | null {
  return /^(?:19\d{2}|[2-9]\d{3})$/u.test(value) ? Number(value) : null;
}

function rowPeriodMatchesMonth(
  spec: ChatChartSpec,
  row: ChatChartRow,
  target: { year: number; month: number },
): boolean | null {
  if (PERIOD_SKIP_TYPES.has(spec.type)) return null;
  if (spec.type === "gantt") {
    const start = parseCellPeriod(row[1]);
    const end = parseCellPeriod(row[2]);
    const startMs = start ? periodStartMs(start) : null;
    const endMs = end ? periodEndMs(end) : null;
    if (startMs === null || endMs === null) return null;
    const targetStart = Date.UTC(target.year, target.month - 1, 1);
    const targetEnd = Date.UTC(target.year, target.month, 0, 23, 59, 59, 999);
    return startMs <= targetEnd && endMs >= targetStart;
  }
  const period = parseCellPeriod(row[0]);
  if (!period || period.month === undefined || period.year === undefined) return null;
  return period.year === target.year && period.month === target.month;
}

function rowPeriodMatchesYear(spec: ChatChartSpec, row: ChatChartRow, targetYear: number): boolean | null {
  if (PERIOD_SKIP_TYPES.has(spec.type)) return null;
  if (spec.type === "gantt") {
    const start = parseCellPeriod(row[1]);
    const end = parseCellPeriod(row[2]);
    if (start?.year === undefined || end?.year === undefined) return null;
    return start.year <= targetYear && end.year >= targetYear;
  }
  const period = parseCellPeriod(row[0]);
  if (!period || period.year === undefined) return null;
  return period.year === targetYear;
}

function normalizedText(cell: ChatChartCell | undefined): string {
  return cell === null || cell === undefined ? "" : String(cell).trim().toLowerCase();
}

function remapRowIndices(
  rows: readonly ChatChartRow[],
  kept: readonly number[],
  spec: Pick<ChatChartSpec, "plot" | "markers" | "forecastAfter">,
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
  meta: Pick<ChatChartSpec, "plot" | "markers" | "forecastAfter">,
  test: (row: ChatChartRow) => boolean | null,
): { changed: boolean; result: Pick<ChatChartSpec, "rows" | "plot" | "markers" | "forecastAfter"> } {
  let applicable = false;
  const kept: number[] = [];
  rows.forEach((row, index) => {
    const matched = test(row);
    if (matched !== null) applicable = true;
    if (matched === true) kept.push(index);
  });
  if (!applicable) return { changed: false, result: { rows, ...meta } };
  return { changed: true, result: remapRowIndices(rows, kept, meta) };
}

function canProjectSeries(spec: ChatChartSpec): boolean {
  if (spec.type !== "line" && spec.type !== "area" && spec.type !== "bar" && spec.type !== "radar") return false;
  const kind = spec.plot?.kind;
  return kind === undefined || kind === "composed" || kind === "lollipop";
}

function applySelectSeriesFilter(
  spec: ChatChartSpec,
  filter: DashboardFilter,
): { spec: ChatChartSpec; changed: boolean } {
  if (!canProjectSeries(spec) || filter.value === null || !filter.options?.length) return { spec, changed: false };
  const optionSet = new Set(filter.options.map((option) => option.value.trim().toLowerCase()));
  const optionLabels = new Set(filter.options.map((option) => (option.label ?? option.value).trim().toLowerCase()));
  const selectedOption = filter.options.find((option) => option.value === filter.value);
  const targetValues = new Set(
    [filter.value, selectedOption?.label]
      .filter((text): text is string => Boolean(text))
      .map((text) => text.trim().toLowerCase()),
  );
  const series = spec.columns.slice(1);
  const recognized = series.some((name) => {
    const lower = name.trim().toLowerCase();
    return optionSet.has(lower) || optionLabels.has(lower);
  });
  if (!recognized) return { spec, changed: false };
  const keptSeriesIndices = series
    .map((name, index) => ({ lower: name.trim().toLowerCase(), index }))
    .filter(({ lower }) => targetValues.has(lower))
    .map(({ index }) => index);
  if (keptSeriesIndices.length === 0) return { spec: { ...spec, rows: [] }, changed: true };
  const keepCols = [0, ...keptSeriesIndices.map((index) => index + 1)];
  const projectRow = (row: ChatChartRow): ChatChartRow => keepCols.map((col) => row[col] ?? null);
  const plot =
    spec.plot?.kind === "composed"
      ? {
          kind: "composed" as const,
          marks: keptSeriesIndices.map((index) =>
            spec.plot?.kind === "composed" ? (spec.plot.marks[index] ?? "bar") : "bar",
          ),
        }
      : spec.plot;
  return {
    changed: true,
    spec: {
      ...spec,
      columns: keepCols.map((col) => spec.columns[col] ?? ""),
      rows: spec.rows.map(projectRow),
      ...(plot === undefined ? {} : { plot }),
      ...(spec.views ? { views: spec.views.map((view) => ({ ...view, rows: view.rows.map(projectRow) })) } : {}),
    },
  };
}

type RowTest = (row: ChatChartRow) => boolean | null;

function periodTest(spec: ChatChartSpec, filter: DashboardFilter): RowTest | null {
  if (filter.value === null) return null;
  if (filter.kind === "month") {
    const target = parseTargetMonth(filter.value);
    return target ? (row) => rowPeriodMatchesMonth(spec, row, target) : null;
  }
  if (filter.kind === "year") {
    const target = parseTargetYear(filter.value);
    return target === null ? null : (row) => rowPeriodMatchesYear(spec, row, target);
  }
  return null;
}

function canFocusRow(spec: ChatChartSpec): boolean {
  if (spec.type === "line" || spec.type === "area") return true;
  return spec.type === "bar" && spec.plot?.kind !== "rings" && spec.plot?.kind !== "radial";
}

function focusedPeriod(spec: ChatChartSpec, filter: DashboardFilter): string | undefined {
  const test = canFocusRow(spec) ? periodTest(spec, filter) : null;
  if (!test || spec.views?.some((view) => test([view.label]) !== null)) return undefined;
  const labels = (spec.views ?? [spec]).map(({ rows }) => {
    const matches = rows.filter((row) => test(row) === true);
    const label = matches[0]?.[0];
    if (matches.length !== 1 || rows.length < 2 || typeof label !== "string") return undefined;
    const period = parseCellPeriod(label);
    const unit = period?.day !== undefined ? "day" : period?.month !== undefined ? "month" : "year";
    return unit === filter.kind ? label : undefined;
  });
  const first = labels[0];
  return labels.every((label) => label === first) ? first : undefined;
}

function applySingleFilter(spec: ChatChartSpec, filter: DashboardFilter): { spec: ChatChartSpec; changed: boolean } {
  if (filter.value === null) return { spec, changed: false };
  let test = periodTest(spec, filter);
  if (filter.kind === "select" && filter.options?.length) {
    const optionValues = new Set(filter.options.map((option) => option.value.trim().toLowerCase()));
    const optionLabels = new Set(filter.options.map((option) => (option.label ?? option.value).trim().toLowerCase()));
    const selectedOption = filter.options.find((option) => option.value === filter.value);
    const targets = new Set(
      [filter.value, selectedOption?.label]
        .filter((text): text is string => Boolean(text))
        .map((text) => text.trim().toLowerCase()),
    );
    const col = spec.type === "scatter" ? 2 : spec.type === "gantt" ? 3 : 0;
    const matchesOption = (row: ChatChartRow) => {
      const value = normalizedText(row[col]);
      return value !== "" && (optionValues.has(value) || optionLabels.has(value));
    };
    const rowMatched =
      spec.rows.some(matchesOption) || (spec.views?.some((view) => view.rows.some(matchesOption)) ?? false);
    if (rowMatched) {
      test = (row) => {
        const value = normalizedText(row[col]);
        return value === "" ? null : targets.has(value);
      };
    } else {
      return applySelectSeriesFilter(spec, filter);
    }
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
      const first = keptByLabel[0];
      const { plot: _plot, markers: _markers, forecastAfter: _forecastAfter, ...base } = spec;
      return {
        changed: true,
        spec: {
          ...base,
          rows: first?.rows ?? [],
          ...(first?.plot === undefined ? {} : { plot: first.plot }),
          ...(first?.markers === undefined ? {} : { markers: first.markers }),
          ...(first?.forecastAfter === undefined ? {} : { forecastAfter: first.forecastAfter }),
          views: keptByLabel,
        },
      };
    }
  }
  const main = applyRowFilter(spec.rows, spec, test);
  let viewsChanged = false;
  const views: ChatChartView[] | undefined = spec.views?.map((view) => {
    const filtered = applyRowFilter(view.rows, view, test);
    if (filtered.changed) viewsChanged = true;
    return { ...view, ...filtered.result };
  });
  if (!main.changed && !viewsChanged) return { spec, changed: false };
  const { plot: _plot, markers: _markers, forecastAfter: _forecastAfter, ...base } = spec;
  return {
    changed: true,
    spec: {
      ...base,
      ...main.result,
      ...(views === undefined ? {} : { views }),
    },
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

export function dashboardChartPeriods(spec: ChatChartSpec): string[] {
  if (PERIOD_SKIP_TYPES.has(spec.type) || spec.type === "gantt") return [];
  const rows = [...spec.rows, ...(spec.views?.flatMap((view) => view.rows) ?? [])];
  const periods = rows.flatMap((row) => {
    const period = parseCellPeriod(row[0]);
    if (period?.year === undefined) return [];
    return [period.month === undefined ? `${period.year}` : `${period.year}-${String(period.month).padStart(2, "0")}`];
  });
  return [...new Set(periods)];
}

const FILTER_ORDER: Readonly<Record<DashboardFilter["kind"], number>> = { month: 0, year: 1, select: 2 };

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
  const months = filters.filter((entry) => entry.kind === "month");
  const years = filters.filter((entry) => entry.kind === "year");
  const other = filter.kind === "month" ? years[0] : months[0];
  if (months.length !== 1 || years.length !== 1 || !other || other.value === null) return [change];
  const year = value.slice(0, 4);
  if (other.value.slice(0, 4) === year) return [change];
  return [change, { filterId: other.id, value: `${year}${other.value.slice(4)}` }];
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
  for (const filter of filters) {
    if (filter.value === null) continue;
    const period = options.focus ? focusedPeriod(current, filter) : undefined;
    if (period !== undefined) {
      focused.add(period);
      changed = true;
      continue;
    }
    const next = applySingleFilter(current, filter);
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
    const first = views[0];
    return {
      spec: first ? { ...current, rows: first.rows, views } : current,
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

export function currentDashboardMonth(now: Date = new Date()): string {
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}`;
}

export function currentDashboardYear(now: Date = new Date()): string {
  return String(now.getFullYear());
}

const MIN_MONTH_INDEX = 1900 * 12;
const MAX_MONTH_INDEX = 9999 * 12 + 11;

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

export function formatDashboardMonth(
  value: string,
  formatDate: (date: Date, options?: Intl.DateTimeFormatOptions) => string,
): string {
  const parsed = parseTargetMonth(value);
  if (!parsed) return value;
  return formatDate(new Date(Date.UTC(parsed.year, parsed.month - 1, 15)), {
    month: "short",
    year: "numeric",
    timeZone: "UTC",
  });
}

const MONTH_IN_TEXT = /(?<=^|[\s(])(?:19\d{2}|2\d{3})-(?:0[1-9]|1[0-2])(?=$|[\s),.:;])/gu;

export function formatDashboardMonthsIn(
  text: string,
  formatDate: (date: Date, options?: Intl.DateTimeFormatOptions) => string,
): string {
  return text.replace(MONTH_IN_TEXT, (month) => formatDashboardMonth(month, formatDate));
}
