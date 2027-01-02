import {
  DASHBOARD_BUTTON_PLACES,
  DASHBOARD_CHANGE_DIRECTIONS,
  DASHBOARD_CHANGE_TONES,
  DASHBOARD_FILTER_KINDS,
  DASHBOARD_LIMITS,
  DASHBOARD_PROGRESS_SHAPES,
  DASHBOARD_SPARKLINE_VARIANTS,
  type DashboardCard,
  type DashboardCardBody,
  type DashboardCardButton,
  type DashboardCardTab,
  type DashboardChange,
  type DashboardFilter,
  type DashboardFilterAction,
  type DashboardRefreshChange,
  type DashboardSnapshot,
  type DashboardStatBody,
  type DashboardTabAction,
  dashboardChartSource,
  dashboardChartType,
  dashboardFilterEnvName,
  dashboardFilterKey,
  dashboardNearestSize,
} from "@openbot/contracts/ipc";
import { redactSecretsKeepingUnscanned, redactText } from "@openbot/logging";
import { Effect } from "effect";
import { z } from "zod";
import type { DashboardRefreshOutcome, DashboardRefreshRun } from "../dashboard-refresher";
import { DashboardChangeRefused, type DashboardStore } from "../dashboard-store";
import { splitsSurrogatePair } from "../model-text-limit";
import { StoredStateFailure } from "../stored-state-effects";
import { type OpenBotToolResponse, openBotToolFailure, openBotToolResult } from "./openbot-tool-result";

export type AgentDashboard = Pick<DashboardStore, "getSnapshot" | "mutate" | "removeAgent"> & {
  runRefresh: (cardId: string) => Effect.Effect<DashboardRefreshRun>;
};

const DASHBOARD_TOOL_ACTIONS = [
  "list",
  "add",
  "update",
  "move",
  "resize",
  "remove",
  "set-filter",
  "remove-filter",
] as const;

export const dashboardToolSchema = z.strictObject({
  action: z.enum(DASHBOARD_TOOL_ACTIONS),
  cardId: z.string().optional(),
  filter: z
    .strictObject({
      id: z.string().optional(),
      key: z.string().optional(),
      label: z.string().optional(),
      kind: z.enum(DASHBOARD_FILTER_KINDS).optional(),
      options: z.array(z.string()).optional(),
      value: z.string().nullable().optional(),
    })
    .optional(),
  title: z.string().optional(),
  chart: z.string().optional(),
  number: z.string().optional(),
  caption: z.string().optional(),
  change: z
    .strictObject({
      text: z.string(),
      direction: z.enum(DASHBOARD_CHANGE_DIRECTIONS),
      tone: z.enum(DASHBOARD_CHANGE_TONES),
    })
    .optional(),
  trend: z.array(z.number()).optional(),
  sparkline: z
    .strictObject({
      labels: z.array(z.string()).optional(),
      variant: z.enum(DASHBOARD_SPARKLINE_VARIANTS).optional(),
      unit: z.string().optional(),
      decimals: z.number().int().optional(),
    })
    .optional(),
  progress: z
    .strictObject({
      value: z.number(),
      max: z.number(),
      shape: z.enum(DASHBOARD_PROGRESS_SHAPES).optional(),
    })
    .optional(),
  numbers: z
    .array(
      z.strictObject({
        value: z.string(),
        label: z.string(),
      }),
    )
    .min(2)
    .optional(),
  text: z.string().optional(),
  cols: z.number().int().optional(),
  rows: z.number().int().optional(),
  before: z
    .string()
    .nullable()
    .refine((cardId) => cardId !== "", "before needs a cardId, or null for the last place.")
    .optional(),
  tab: z.string().optional(),
  request: z.string().optional(),
  buttons: z
    .array(
      z.strictObject({
        label: z.string(),
        message: z.string(),
        place: z.enum(DASHBOARD_BUTTON_PLACES).optional(),
        primary: z.boolean().optional(),
      }),
    )
    .optional(),
  refresh: z
    .strictObject({
      command: z.string(),
      everySeconds: z.number().int(),
    })
    .nullable()
    .optional(),
});

const cardShape = dashboardToolSchema.shape;

export const advertisedDashboardToolSchema = z.looseObject({
  ...cardShape,
  filter: z
    .looseObject({
      key: z.string().optional(),
      options: z.array(z.string()).optional(),
      value: z.string().nullable().optional(),
    })
    .optional(),
  change: z.looseObject(cardShape.change.unwrap().shape).optional(),
  sparkline: z.looseObject(cardShape.sparkline.unwrap().shape).optional(),
  progress: z.looseObject(cardShape.progress.unwrap().shape).optional(),
  numbers: z.array(z.looseObject(cardShape.numbers.unwrap().element.shape)).optional(),
  buttons: z.array(z.looseObject(cardShape.buttons.unwrap().element.shape)).optional(),
  refresh: z.looseObject(cardShape.refresh.unwrap().unwrap().shape).nullable().optional(),
});

type DashboardToolArguments = z.infer<typeof dashboardToolSchema>;

const IGNORED_FIELDS_NAMED = 5;
const IGNORED_FIELD_LENGTH = 40;
const DASHBOARD_LIST_PREVIEW_CHARS = 200;
const FILTER_RULES = `OpenBot did not save the filter. key: a letter, then a-z, 0-9 or _ (${DASHBOARD_LIMITS.filterKey} characters at most). label: 1 to ${DASHBOARD_LIMITS.filterLabel} characters. options: only for select, 1 to ${DASHBOARD_LIMITS.filterOptions} different texts of at most ${DASHBOARD_LIMITS.filterOptionValue} characters. value: YYYY-Www (ISO week) for week, YYYY-MM for month, YYYY for year, one of the options for select, or null for All.`;
const DASHBOARD_LIST_MAX_BYTES = 32_000;
const SAVE_FAILED = "OpenBot could not save the Dashboard.";
const REFRESH_NEEDED =
  "Give refresh {command,everySeconds}. The command reads the source once and prints only the full card content, with no model call. With no live source, or when an update needs a model, save the values in a file in your workspace and print that file. A routine can update the file.";

function listedStat(body: DashboardStatBody) {
  return {
    number: redactSecretsKeepingUnscanned(body.value),
    ...(body.caption === undefined ? {} : { caption: redactSecretsKeepingUnscanned(body.caption) }),
    ...(body.change === undefined
      ? {}
      : { change: { ...body.change, text: redactSecretsKeepingUnscanned(body.change.text) } }),
    ...(body.trend === undefined ? {} : { trend: body.trend }),
    ...(body.sparkline === undefined
      ? {}
      : {
          sparkline: {
            ...body.sparkline,
            ...(body.sparkline.labels === undefined
              ? {}
              : { labels: body.sparkline.labels.map((label) => redactSecretsKeepingUnscanned(label)) }),
            ...(body.sparkline.unit === undefined ? {} : { unit: redactSecretsKeepingUnscanned(body.sparkline.unit) }),
          },
        }),
    ...(body.progress === undefined ? {} : { progress: body.progress }),
  };
}

function listedContent(body: DashboardCardBody, withSource: boolean) {
  switch (body.kind) {
    case "chart":
      return {
        chartType: dashboardChartType(body),
        ...(withSource ? { chart: redactSecretsKeepingUnscanned(body.source) } : {}),
      };
    case "stat":
      return listedStat(body);
    case "numbers":
      return {
        numbers: body.items.map((item) => ({
          value: redactSecretsKeepingUnscanned(item.value),
          label: redactSecretsKeepingUnscanned(item.label),
        })),
      };
    case "text":
      return { text: redactSecretsKeepingUnscanned(body.text) };
  }
}

const OVERVIEW_TAB = "Overview";

function tabNamed(tabs: readonly DashboardCardTab[], name: string): DashboardCardTab | undefined {
  const wanted = name.trim().toLowerCase();
  return tabs.find((tab) => tab.name.toLowerCase() === wanted);
}

function chosenTab(
  tabs: readonly DashboardCardTab[],
  name: string | undefined,
  newId: () => string,
): DashboardCardTab | null | undefined {
  if (name === undefined) return undefined;
  const known = tabNamed(tabs, name);
  if (known) return known;
  return name.trim().toLowerCase() === OVERVIEW_TAB.toLowerCase() ? null : { id: newId(), name };
}

function listedTabName(tabId: string | undefined, tabs: readonly DashboardCardTab[]): string {
  const name = tabs.find((tab) => tab.id === tabId)?.name;
  return name === undefined ? OVERVIEW_TAB : redactSecretsKeepingUnscanned(name);
}

function listedTab(card: DashboardCard, tabs: readonly DashboardCardTab[]) {
  return tabs.length === 0 ? {} : { tab: listedTabName(card.tabId, tabs) };
}

function listedCard(card: DashboardCard, tabs: readonly DashboardCardTab[], agentId: string, withSource: boolean) {
  const content = listedContent(card.body, withSource);
  return {
    cardId: card.id,
    title: redactSecretsKeepingUnscanned(card.title),
    kind: card.body.kind,
    ...content,
    cols: card.cols,
    rows: card.rows,
    ...listedTab(card, tabs),
    madeByYou: card.agentId === agentId,
    ...(card.request === undefined ? {} : { request: redactSecretsKeepingUnscanned(card.request) }),
    ...(card.buttons === undefined
      ? {}
      : {
          buttons: card.buttons.map((button) => ({
            ...button,
            label: redactSecretsKeepingUnscanned(button.label),
            message: redactSecretsKeepingUnscanned(button.message),
          })),
        }),
    ...(card.refresh === undefined ? {} : { refresh: listedRefresh(card, agentId) }),
    updatedAt: card.updatedAt,
  };
}

function listedRefresh(card: DashboardCard, agentId: string) {
  const refresh = card.refresh;
  if (!refresh) return undefined;
  return {
    everySeconds: refresh.everySeconds,
    ...(card.agentId === agentId && refresh.command !== undefined
      ? { command: redactSecretsKeepingUnscanned(refresh.command) }
      : {}),
    ...(refresh.failure === undefined ? {} : { lastRunFailed: refreshFailureText(refresh.failure) }),
  };
}

function refreshFailureText(outcome: Exclude<DashboardRefreshOutcome, "ok">) {
  switch (outcome) {
    case "gone":
      return "The card or its update changed before the run ended.";
    case "exit":
      return "The command exited with an error. Run it in a shell to see why.";
    case "timeout":
      return "The command did not end in 20 seconds.";
    case "output":
      return 'The command output did not fit the card: a chart needs chart block lines, a number its value on the first line and an optional caption on the second line, or one JSON object with the fields of number. A numbers card needs one JSON object with numbers: 2 to 4 items, each with only a value and a label. It shows no caption or other field. A text card takes Markdown, not JSON. It needs at least one line and at most 64 KiB, and shows only the first 2,000 characters. When the command read the source and there is nothing to list, print a line that says so, such as "No open tasks" for a task list. Change the command to do this: new text alone stays only until the next update. When it cannot read the source, exit with an error.';
    case "start":
      return "The command could not start.";
  }
}

function ignoredFieldsText(fields: readonly string[]): string {
  const names = fields.slice(0, IGNORED_FIELDS_NAMED).map((field) => redactText(field).slice(0, IGNORED_FIELD_LENGTH));
  const more = fields.length - names.length;
  return `A numbers card shows only the value and label of each item. The card does not show these fields of the output: ${names.join(", ")}${more > 0 ? ` and ${more} more` : ""}. Put needed text in the title or a label.`;
}

function previewText(raw: string): string {
  const collapsed = redactSecretsKeepingUnscanned(raw).replace(/\s+/gu, " ").trim();
  if (collapsed.length <= DASHBOARD_LIST_PREVIEW_CHARS) return collapsed;
  const limit = DASHBOARD_LIST_PREVIEW_CHARS - 1;
  const end = splitsSurrogatePair(collapsed, limit) ? limit - 1 : limit;
  return `${collapsed.slice(0, end).trimEnd()}…`;
}

function cardPreview(body: DashboardCardBody): string {
  switch (body.kind) {
    case "chart":
      return `${dashboardChartType(body)} chart`;
    case "stat": {
      const parts = [
        body.value,
        body.caption,
        body.change ? `${body.change.text} (${body.change.direction})` : undefined,
        body.progress ? `${body.progress.value}/${body.progress.max} (${body.progress.shape})` : undefined,
        body.trend ? `${body.trend.length} trend pts` : undefined,
      ].filter((part): part is string => part !== undefined && part !== "");
      return previewText(parts.join(" · "));
    }
    case "numbers":
      return previewText(body.items.map((item) => `${item.label}: ${item.value}`).join(" · "));
    case "text":
      return previewText(body.text);
  }
}

function listedCardSummary(card: DashboardCard, tabs: readonly DashboardCardTab[], agentId: string) {
  return {
    cardId: card.id,
    title: redactSecretsKeepingUnscanned(card.title),
    kind: card.body.kind,
    preview: cardPreview(card.body),
    cols: card.cols,
    rows: card.rows,
    ...listedTab(card, tabs),
    madeByYou: card.agentId === agentId,
    ...(card.refresh?.failure === undefined ? {} : { refreshFailed: card.refresh.failure }),
    updatedAt: card.updatedAt,
  };
}

function listedFilter(filter: DashboardFilter, tabs: readonly DashboardCardTab[]) {
  return {
    filterId: filter.id,
    key: filter.key,
    envVar: dashboardFilterEnvName(filter.key),
    label: redactSecretsKeepingUnscanned(filter.label),
    kind: filter.kind,
    value: filter.value === null ? null : redactSecretsKeepingUnscanned(filter.value),
    ...(filter.options === undefined
      ? {}
      : {
          options: filter.options.map((option) => ({
            value: redactSecretsKeepingUnscanned(option.value),
            ...(option.label === undefined ? {} : { label: redactSecretsKeepingUnscanned(option.label) }),
          })),
        }),
    ...(tabs.length === 0 ? {} : { tab: listedTabName(filter.tabId, tabs) }),
  };
}

function refreshFailureMap(cards: readonly ReturnType<typeof listedCardSummary>[]) {
  const details: Partial<Record<Exclude<DashboardRefreshOutcome, "ok">, string>> = {};
  for (const card of cards) {
    if (card.refreshFailed !== undefined && details[card.refreshFailed] === undefined) {
      details[card.refreshFailed] = refreshFailureText(card.refreshFailed);
    }
  }
  return Object.keys(details).length > 0 ? details : undefined;
}

function listDashboard(snapshot: DashboardSnapshot, agentId: string, cardId: string | undefined): OpenBotToolResponse {
  const tabs = snapshot.tabs ?? [];
  const filters = snapshot.filters ?? [];
  if (cardId !== undefined) {
    const card = snapshot.cards.find((candidate) => candidate.id === cardId);
    return card
      ? openBotToolResult({ card: listedCard(card, tabs, agentId, true) })
      : openBotToolFailure("No Dashboard card has this cardId. List the cards first.");
  }
  const all = snapshot.cards.map((card) => listedCardSummary(card, tabs, agentId));
  const build = (cards: readonly ReturnType<typeof listedCardSummary>[], omitted: number) => {
    const refreshFailures = refreshFailureMap(cards);
    return {
      cards,
      ...(tabs.length === 0
        ? {}
        : { tabs: [OVERVIEW_TAB, ...tabs.map((tab) => redactSecretsKeepingUnscanned(tab.name))] }),
      ...(filters.length === 0 ? {} : { filters: filters.map((filter) => listedFilter(filter, tabs)) }),
      ...(refreshFailures ? { refreshFailures } : {}),
      cardLimit: DASHBOARD_LIMITS.cards,
      ...(cards.length > 0 ? { next: "Pass cardId with action='list' to inspect a card's full definition." } : {}),
      ...(omitted > 0 ? { truncated: true as const, omittedCards: omitted } : {}),
    };
  };
  const full = build(all, 0);
  if (Buffer.byteLength(JSON.stringify(full), "utf8") <= DASHBOARD_LIST_MAX_BYTES) return openBotToolResult(full);
  const kept = [...all];
  while (
    kept.length > 1 &&
    Buffer.byteLength(JSON.stringify(build(kept, all.length - kept.length)), "utf8") > DASHBOARD_LIST_MAX_BYTES
  )
    kept.pop();
  return openBotToolResult(build(kept, all.length - kept.length));
}

function buttonsFrom(buttons: NonNullable<DashboardToolArguments["buttons"]>): DashboardCardButton[] {
  return buttons.map(({ label, message, place, primary }) => ({
    label,
    message,
    place: place ?? "bottom",
    ...(primary ? { primary: true } : {}),
  }));
}

type BodyResult = { body: DashboardCardBody } | { error: string } | null;

function statFrom(number: string, args: DashboardToolArguments): DashboardStatBody {
  return {
    kind: "stat",
    value: number,
    ...(args.caption === undefined ? {} : { caption: args.caption }),
    ...(args.change === undefined ? {} : { change: args.change }),
    ...(args.trend === undefined ? {} : { trend: args.trend }),
    ...(args.sparkline === undefined ? {} : { sparkline: sparklineFrom(args.sparkline) }),
    ...(args.progress === undefined
      ? {}
      : { progress: { value: args.progress.value, max: args.progress.max, shape: args.progress.shape ?? "bar" } }),
  };
}

function sparklineFrom({ labels, variant, unit, decimals }: NonNullable<DashboardToolArguments["sparkline"]>) {
  return {
    ...(labels === undefined ? {} : { labels }),
    ...(variant === undefined ? {} : { variant }),
    ...(unit === undefined ? {} : { unit }),
    ...(decimals === undefined ? {} : { decimals }),
  };
}

function bodyFrom(args: DashboardToolArguments): BodyResult {
  if (args.sparkline) {
    if (!args.trend || args.number === undefined) return { error: "Give sparkline with number and trend." };
    if (args.sparkline.labels && args.sparkline.labels.length !== args.trend.length)
      return { error: "Give one sparkline label for each trend value, in the same order." };
    if (!Object.keys(args.sparkline).length) return { error: "Give sparkline labels, variant, unit or decimals." };
  }
  const given = [args.chart, args.number, args.numbers, args.text].filter((value) => value !== undefined).length;
  const numberParts = [args.caption, args.change, args.trend, args.progress].some((value) => value !== undefined);
  if (numberParts && args.number === undefined)
    return { error: "Give caption, change, trend and progress only with number." };
  if (args.trend !== undefined && args.progress !== undefined) return { error: "Give trend or progress, not both." };
  if (given === 0) return null;
  if (given > 1) return { error: "Give exactly one of chart, number, numbers or text." };
  if (args.chart !== undefined) return { body: { kind: "chart", source: dashboardChartSource(args.chart) } };
  if (args.number !== undefined) return { body: statFrom(args.number, args) };
  if (args.numbers !== undefined) return { body: { kind: "numbers", items: args.numbers } };
  return { body: { kind: "text", text: args.text ?? "" } };
}

function cardSize(snapshot: DashboardSnapshot, cardId: string) {
  const card = snapshot.cards.find((candidate) => candidate.id === cardId);
  return card ? { cardId, cols: card.cols, rows: card.rows } : { cardId };
}

function refusalResponse(
  refusal: DashboardChangeRefused,
  body: DashboardCardBody | undefined,
  args: DashboardToolArguments,
): OpenBotToolResponse {
  if (refusal.reason === "size" && body) {
    const nearest = dashboardNearestSize(body, args.cols ?? 1, args.rows ?? 1);
    return nearest
      ? openBotToolFailure(
          `${refusal.message} The nearest size that fits is cols ${nearest.cols}, rows ${nearest.rows}.`,
          {
            cols: nearest.cols,
            rows: nearest.rows,
          },
        )
      : openBotToolFailure(refusal.message);
  }
  if (refusal.reason === "refresh")
    return openBotToolFailure(
      `${refusal.message} Give refresh.command and refresh.everySeconds from ${DASHBOARD_LIMITS.refreshMinSeconds} to ${DASHBOARD_LIMITS.refreshMaxSeconds}.`,
    );
  if (refusal.reason === "chart")
    return openBotToolFailure(
      `${refusal.message} Use openbot-charts. Give a base type, options, a CSV header and rows with the same column count. Omit the fences.`,
    );
  if (refusal.reason === "content" && args.action === "set-filter") return openBotToolFailure(FILTER_RULES);
  return openBotToolFailure(refusal.message);
}

type AgentDashboardChange = Exclude<
  DashboardChange,
  DashboardRefreshChange | DashboardTabAction | DashboardFilterAction
>;

function findFilterByArgs(
  filters: readonly DashboardFilter[],
  input: NonNullable<DashboardToolArguments["filter"]> | undefined,
  tab: DashboardCardTab | null | undefined,
): { found: DashboardFilter | undefined } | { error: string } {
  if (input?.id !== undefined) return { found: filters.find((candidate) => candidate.id === input.id) };
  const key = input?.key?.trim().toLowerCase();
  if (key === undefined) return { found: undefined };
  if (tab !== undefined) {
    const tabId = tab?.id;
    return { found: filters.find((candidate) => candidate.key === key && candidate.tabId === tabId) };
  }
  const matches = filters.filter((candidate) => candidate.key === key);
  if (matches.length > 1) return { error: "More than one tab has this filter key. Give tab or filter.id." };
  return { found: matches[0] };
}

function filterChangeFor(
  args: DashboardToolArguments,
  snapshot: DashboardSnapshot,
  tab: DashboardCardTab | null | undefined,
  newId: () => string,
): { change: AgentDashboardChange; filterKey?: string; filterTabId?: string } | { error: string } {
  const filters = snapshot.filters ?? [];
  const input = args.filter;
  const lookup = findFilterByArgs(filters, input, tab);
  if ("error" in lookup) return lookup;
  if (args.action === "remove-filter") {
    if (!lookup.found) return { error: "remove-filter needs filter.id or filter.key of an existing filter." };
    return { change: { type: "remove-filter", filterId: lookup.found.id } };
  }
  if (!input) return { error: "set-filter needs filter." };
  const existing = lookup.found;
  const label = input.label ?? existing?.label;
  const kind = input.kind ?? existing?.kind;
  if (!label || !kind)
    return { error: "A new filter needs filter.label and filter.kind (week, month, year or select)." };
  const options =
    input.options !== undefined
      ? input.options.map((value) => ({ value }))
      : kind === "select"
        ? existing?.options
        : undefined;
  const key = input.key ?? existing?.key ?? dashboardFilterKey(label);
  const id = existing?.id ?? input.id ?? newId();
  return {
    filterKey: key.trim().toLowerCase(),
    filterTabId: tab === undefined ? existing?.tabId : tab?.id,
    change: {
      type: "put-filter",
      filter: {
        id,
        key,
        label,
        kind,
        ...(options === undefined ? {} : { options }),
        ...(input.value === undefined ? {} : { value: input.value }),
        ...(tab === undefined
          ? existing?.tabId
            ? { tab: snapshot.tabs?.find((entry) => entry.id === existing.tabId) ?? null }
            : {}
          : { tab }),
      },
    },
  };
}

function changeFor(
  args: DashboardToolArguments,
  agentId: string,
  snapshot: DashboardSnapshot,
  newCardId: () => string,
):
  | { change: AgentDashboardChange; body?: DashboardCardBody; filterKey?: string; filterTabId?: string }
  | { error: string } {
  const tabs = snapshot.tabs ?? [];
  const body = args.action === "add" || args.action === "update" ? bodyFrom(args) : null;
  if (body && "error" in body) return body;
  if (args.tab !== undefined && (args.tab.trim() === "" || args.tab.trim().length > DASHBOARD_LIMITS.tabName))
    return { error: `tab needs a name of 1 to ${DASHBOARD_LIMITS.tabName} characters.` };
  const tab = chosenTab(tabs, args.tab, newCardId);
  if (
    tab !== undefined &&
    args.action !== "add" &&
    args.action !== "update" &&
    args.action !== "set-filter" &&
    args.action !== "remove-filter"
  )
    return { error: "Give tab only with add, update, set-filter or remove-filter." };
  if (args.action === "set-filter" || args.action === "remove-filter")
    return filterChangeFor(args, snapshot, tab, newCardId);
  const needsCardId = { error: `${args.action} needs cardId.` };
  switch (args.action) {
    case "add": {
      if (!body) return { error: "add needs one of chart, number, numbers or text." };
      if (args.title === undefined) return { error: "add needs title." };
      if (!args.refresh) return { error: `add needs refresh. ${REFRESH_NEEDED}` };
      return {
        body: body.body,
        change: {
          type: "add",
          card: {
            id: newCardId(),
            agentId,
            title: args.title,
            body: body.body,
            ...(args.cols === undefined ? {} : { cols: args.cols }),
            ...(args.rows === undefined ? {} : { rows: args.rows }),
            ...(args.request === undefined ? {} : { request: args.request }),
            ...(args.buttons ? { buttons: buttonsFrom(args.buttons) } : {}),
            refresh: args.refresh,
            ...(args.before === undefined ? {} : { beforeCardId: args.before }),
            ...(tab === undefined ? {} : { tab }),
          },
        },
      };
    }
    case "update": {
      if (args.cardId === undefined) return needsCardId;
      if (
        !body &&
        args.title === undefined &&
        args.request === undefined &&
        args.buttons === undefined &&
        args.refresh === undefined &&
        tab === undefined
      )
        return {
          error: "update needs title, request, buttons, refresh, tab, or one of chart, number, numbers or text.",
        };
      return {
        ...(body ? { body: body.body } : {}),
        change: {
          type: "update",
          cardId: args.cardId,
          patch: {
            ...(args.title === undefined ? {} : { title: args.title }),
            ...(body ? { body: body.body } : {}),
            ...(args.request === undefined ? {} : { request: args.request }),
            ...(args.buttons === undefined ? {} : { buttons: buttonsFrom(args.buttons) }),
            ...(args.refresh === undefined ? {} : { refresh: args.refresh }),
            ...(tab === undefined ? {} : { tab }),
          },
        },
      };
    }
    case "move":
      if (args.cardId === undefined) return needsCardId;
      return { change: { type: "move", cardId: args.cardId, beforeCardId: args.before ?? null } };
    case "resize":
      if (args.cardId === undefined) return needsCardId;
      if (args.cols === undefined || args.rows === undefined) return { error: "resize needs cols and rows." };
      return { change: { type: "resize", cardId: args.cardId, cols: args.cols, rows: args.rows } };
    case "remove":
      if (args.cardId === undefined) return needsCardId;
      return { change: { type: "remove", cardId: args.cardId } };
    case "list":
      return { error: "list changes nothing." };
  }
}

export function runDashboardTool(
  dashboard: AgentDashboard,
  agentId: string,
  args: DashboardToolArguments,
  newCardId: () => string,
): Effect.Effect<OpenBotToolResponse, StoredStateFailure> {
  const current = dashboard.getSnapshot();
  if (args.action === "list") return Effect.succeed(listDashboard(current, agentId, args.cardId));
  const planned = changeFor(args, agentId, current, newCardId);
  if ("error" in planned) return Effect.succeed(openBotToolFailure(planned.error));
  const { change } = planned;
  if (change.type === "update" && change.patch.refresh !== undefined) {
    const maker = current.cards.find((card) => card.id === change.cardId)?.agentId;
    if (maker !== undefined && maker !== agentId)
      return Effect.succeed(openBotToolFailure("Only the agent that made this card can change its refresh."));
  }
  const sizedCard = (snapshot: DashboardSnapshot) => {
    switch (change.type) {
      case "add":
        return cardSize(snapshot, change.card.id);
      case "update":
      case "resize":
        return cardSize(snapshot, change.cardId);
      case "move":
        return {
          cardId: change.cardId,
          position: snapshot.cards.findIndex((card) => card.id === change.cardId) + 1,
        };
      case "remove":
        return { cardId: change.cardId, removed: true };
      case "put-filter": {
        const tabs = snapshot.tabs ?? [];
        const saved = snapshot.filters?.find(
          (candidate) =>
            candidate.id === change.filter.id ||
            (candidate.key === planned.filterKey && candidate.tabId === planned.filterTabId),
        );
        return saved ? { filter: listedFilter(saved, tabs) } : { filterId: change.filter.id };
      }
      case "remove-filter":
        return { filterId: change.filterId, removed: true };
    }
  };
  const resizedBody =
    planned.body ??
    (change.type === "resize" ? current.cards.find((card) => card.id === change.cardId)?.body : undefined);
  const refreshedCardId =
    args.refresh && (change.type === "add" || change.type === "update")
      ? change.type === "add"
        ? change.card.id
        : args.cardId
      : undefined;
  const withRefreshHint = (result: ReturnType<typeof sizedCard>) => {
    if (change.type !== "update") return result;
    const card = dashboard.getSnapshot().cards.find((candidate) => candidate.id === change.cardId);
    return card && card.agentId === agentId && card.refresh?.command === undefined
      ? { ...result, refreshMissing: REFRESH_NEEDED }
      : result;
  };
  const withFirstRun = (result: ReturnType<typeof sizedCard>) =>
    refreshedCardId === undefined
      ? Effect.succeed(openBotToolResult(withRefreshHint(result)))
      : dashboard.runRefresh(refreshedCardId).pipe(
          Effect.map(({ outcome, ignoredFields }) =>
            openBotToolResult(
              outcome === "ok"
                ? {
                    ...result,
                    firstUpdate: "done",
                    ...(ignoredFields.length ? { notShown: ignoredFieldsText(ignoredFields) } : {}),
                  }
                : { ...result, firstUpdateFailed: refreshFailureText(outcome) },
            ),
          ),
        );
  return dashboard.mutate(change).pipe(
    Effect.map(sizedCard),
    Effect.flatMap(withFirstRun),
    Effect.catch((failure) =>
      failure.cause instanceof DashboardChangeRefused
        ? Effect.succeed(refusalResponse(failure.cause, resizedBody, args))
        : Effect.fail(new StoredStateFailure({ cause: new Error(SAVE_FAILED) })),
    ),
  );
}
