import assert from "node:assert/strict";
import { mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { parseArgs } from "node:util";
import { parseChatChart } from "@openbot/contracts/chat-chart";
import {
  type DashboardDateFormat,
  dashboardChartPeriods,
  dashboardFilterChanges,
  filterDashboardChart,
  formatDashboardPeriod,
  formatDashboardPeriodsIn,
  formatDashboardPeriodTick,
  orderDashboardFilters,
  stepDashboardMonth,
  stepDashboardWeek,
} from "@openbot/contracts/dashboard-filters";
import { dashboardWeekAt, dashboardWeekIndex } from "@openbot/contracts/dashboard-weeks";
import {
  type DashboardCard,
  type DashboardFilter,
  dashboardCardChart,
  parseDashboardAction,
} from "@openbot/contracts/ipc";
import { Effect } from "effect";
import { z } from "zod";
import { type AgentDashboard, dashboardToolSchema, runDashboardTool } from "../src/backend/agent/dashboard-tools";
import { DashboardRefresher, dashboardCommandEnvironment } from "../src/backend/dashboard-refresher";
import { DASHBOARD_FILE, DashboardStore } from "../src/backend/dashboard-store";
import { runCauseEffect } from "../src/backend/effect-boundary";

const OUT = resolve(import.meta.dirname, "../.openbot-build/dashboard-number-forms-e2e");
const { values: options } = parseArgs({
  options: { "user-data": { type: "string" }, "agent-id": { type: "string", default: "agent-number-forms" } },
});
const agentId = options["agent-id"];
const scratch = await mkdtemp(join(tmpdir(), "openbot-dashboard-number-forms-"));
const userData = options["user-data"] ?? join(scratch, "user-data");
const workspace = join(scratch, "workspace");
mkdirSync(workspace, { recursive: true });

const store = new DashboardStore(join(userData, DASHBOARD_FILE));
await runCauseEffect(store.initialize());
const refresher = new DashboardRefresher({
  store,
  context: () => Effect.succeed({ cwd: workspace, env: dashboardCommandEnvironment(process.env.PATH ?? null) }),
});
const dashboard: AgentDashboard = {
  getSnapshot: () => store.getSnapshot(),
  mutate: (change) => store.mutate(change),
  removeAgent: (id) => store.removeAgent(id),
  runRefresh: (cardId) => refresher.runNow(cardId),
};

const listedCardSchema = z.object({
  cardId: z.string(),
  title: z.string().optional(),
  kind: z.string().optional(),
  preview: z.string().optional(),
  cols: z.number().optional(),
  rows: z.number().optional(),
  madeByYou: z.boolean().optional(),
  tab: z.string().optional(),
  change: z.object({ text: z.string(), direction: z.string(), tone: z.string() }).optional(),
  trend: z.array(z.number()).optional(),
  sparkline: dashboardToolSchema.shape.sparkline,
  progress: z.object({ shape: z.string() }).optional(),
  numbers: z.array(z.object({ value: z.string(), label: z.string() })).optional(),
  text: z.string().optional(),
  refresh: z.object({ command: z.string().optional(), lastRunFailed: z.string().optional() }).optional(),
});
const listedFilterSchema = z.object({
  filterId: z.string(),
  key: z.string(),
  envVar: z.string(),
  label: z.string(),
  kind: z.string(),
  value: z.string().nullable(),
  options: z.array(z.object({ value: z.string(), label: z.string().optional() })).optional(),
  tab: z.string().optional(),
});
const toolResultSchema = z.object({
  cardId: z.string().optional(),
  filterId: z.string().optional(),
  removed: z.boolean().optional(),
  cols: z.number().optional(),
  rows: z.number().optional(),
  error: z.string().optional(),
  firstUpdate: z.string().optional(),
  firstUpdateFailed: z.string().optional(),
  notShown: z.string().optional(),
  schemaError: z.array(z.string()).optional(),
  card: listedCardSchema.optional(),
  cards: z.array(listedCardSchema).optional(),
  tabs: z.array(z.string()).optional(),
  filter: listedFilterSchema.optional(),
  filters: z.array(listedFilterSchema).optional(),
});
type ToolResult = z.infer<typeof toolResultSchema>;

let nextId = 0;
const steps: Array<{ step: string; success: boolean; result: ToolResult }> = [];

async function call(step: string, input: z.input<typeof dashboardToolSchema>) {
  const parsed = dashboardToolSchema.safeParse(input);
  if (!parsed.success) {
    const result: ToolResult = { schemaError: parsed.error.issues.map((issue) => issue.path.join(".")) };
    steps.push({ step, success: false, result });
    return { success: false, result };
  }
  const response = await runCauseEffect(
    runDashboardTool(dashboard, agentId, parsed.data, () => `number-forms-${++nextId}`),
  );
  const result = toolResultSchema.parse(JSON.parse(response.contentItems[0]?.text ?? "{}"));
  steps.push({ step, success: response.success, result });
  return { success: response.success, result };
}

function card(cardId: string | undefined): DashboardCard {
  const found = store.getSnapshot().cards.find((candidate) => candidate.id === cardId);
  assert.ok(found, `card ${cardId} exists`);
  return found;
}

function storedVersion(path: string): number {
  return z.object({ version: z.number() }).parse(JSON.parse(readFileSync(path, "utf8"))).version;
}

function shellJson(value: unknown): string {
  return `printf '%s' '${JSON.stringify(value)}'`;
}

function printing(content: unknown) {
  return { command: shellJson(content), everySeconds: 3600 };
}

const buttoned = await call("add a text card with buttons", {
  action: "add",
  title: "Needs you",
  text: "- Q4 brief [Approve](action:approve-brief)",
  buttons: [{ label: "Approve  all", message: "Approve all.", primary: true }],
  refresh: { command: "printf '%s' '- Q4 brief is late [Approve](action:approve-brief)'", everySeconds: 3600 },
});
assert.equal(buttoned.result.firstUpdate, "done");
const buttonedId = buttoned.result.cardId;
assert.deepEqual(card(buttonedId).buttons, [
  { label: "Approve all", message: "Approve all.", place: "bottom", primary: true },
]);
assert.deepEqual(card(buttonedId).body, { kind: "text", text: "- Q4 brief is late [Approve](action:approve-brief)" });
await call("move the button", {
  action: "update",
  cardId: buttonedId,
  buttons: [{ label: "Approve all", message: "Approve all.", place: "top" }],
});
await runCauseEffect(refresher.runNow(buttonedId ?? ""));
await call("change only the title", { action: "update", cardId: buttonedId, title: "Needs you today" });
assert.deepEqual(card(buttonedId).buttons, [{ label: "Approve all", message: "Approve all.", place: "top" }]);
assert.equal(storedVersion(join(userData, DASHBOARD_FILE)), 4);
const buttonStore = new DashboardStore(join(userData, DASHBOARD_FILE));
await runCauseEffect(buttonStore.initialize());
assert.deepEqual(buttonStore.getSnapshot(), store.getSnapshot());
for (const [step, buttons] of [
  ["refuse four buttons", ["A", "B", "C", "D"].map((label) => ({ label, message: label }))],
  ["refuse two buttons with one label", ["A", "A"].map((label) => ({ label, message: label }))],
  ["refuse a blank message", [{ label: "A", message: " " }]],
] as const) {
  const refused = await call(step, { action: "update", cardId: buttonedId, buttons: [...buttons] });
  assert.equal(refused.success, false);
}
await call("remove the buttons", { action: "update", cardId: buttonedId, buttons: [] });
assert.equal(card(buttonedId).buttons, undefined);
assert.equal(storedVersion(join(userData, DASHBOARD_FILE)), 1);
await call("remove the card with buttons", { action: "remove", cardId: buttonedId });

const missingRefresh = await call("refuse a card with no refresh command", {
  action: "add",
  title: "Runs this week",
  number: "412",
});
assert.equal(missingRefresh.success, false);
assert.match(missingRefresh.result.error ?? "", /^add needs refresh\./);
assert.equal(store.getSnapshot().cards.length, 0);

const change = await call("add number with change", {
  action: "add",
  title: "Runs this week",
  request: "How many runs this week?",
  number: "412",
  caption: "vs last week",
  change: { text: "18%", direction: "up", tone: "good" },
  refresh: printing({ number: "412", caption: "vs last week", change: { text: "18%", direction: "up", tone: "good" } }),
});
assert.equal(change.success, true);
assert.equal(change.result.firstUpdate, "done");
assert.deepEqual(card(change.result.cardId).body, {
  kind: "stat",
  value: "412",
  caption: "vs last week",
  change: { text: "18%", direction: "up", tone: "good" },
});
assert.deepEqual([card(change.result.cardId).cols, card(change.result.cardId).rows], [1, 1]);

const trend = await call("add number with trend", {
  action: "add",
  title: "Replies per day",
  number: "27",
  caption: "Last 8 days",
  change: { text: "4 fewer", direction: "down", tone: "bad" },
  trend: [18, 22, 31, 29, 35, 33, 31, 27],
  refresh: printing({
    number: "27",
    caption: "Last 8 days",
    change: { text: "4 fewer", direction: "down", tone: "bad" },
    trend: [18, 22, 31, 29, 35, 33, 31, 27],
  }),
});
assert.equal(trend.success, true);
assert.deepEqual([card(trend.result.cardId).cols, card(trend.result.cardId).rows], [2, 1]);

const bar = await call("add number with bar", {
  action: "add",
  title: "Spend this month",
  number: "$84.20",
  caption: "Of a $120 budget",
  progress: { value: 84.2, max: 120 },
  refresh: printing({
    number: "$84.20",
    caption: "Of a $120 budget",
    progress: { value: 84.2, max: 120, shape: "bar" },
  }),
});
assert.equal(bar.success, true);
const barBody = card(bar.result.cardId).body;
assert.ok(barBody.kind === "stat");
assert.deepEqual(barBody.progress, {
  value: 84.2,
  max: 120,
  shape: "bar",
});

const ring = await call("add number with ring", {
  action: "add",
  title: "Tasks done",
  number: "68%",
  caption: "34 of 50",
  progress: { value: 34, max: 50, shape: "ring" },
  refresh: printing({ number: "68%", caption: "34 of 50", progress: { value: 34, max: 50, shape: "ring" } }),
});
assert.equal(ring.success, true);

const numbers = await call("add numbers row", {
  action: "add",
  title: "Pipeline",
  numbers: [
    { value: "42", label: "Leads" },
    { value: "17", label: "Calls" },
    { value: "6", label: "Deals" },
    { value: "$18.4k", label: "Won" },
  ],
  refresh: printing({
    numbers: [
      { value: "42", label: "Leads" },
      { value: "17", label: "Calls" },
      { value: "6", label: "Deals" },
      { value: "$18.4k", label: "Won" },
    ],
  }),
});
assert.equal(numbers.success, true);
assert.equal(card(numbers.result.cardId).body.kind, "numbers");
assert.deepEqual([card(numbers.result.cardId).cols, card(numbers.result.cardId).rows], [2, 1]);

const tooSmall = await call("resize numbers row to 1x1", {
  action: "resize",
  cardId: numbers.result.cardId,
  cols: 1,
  rows: 1,
});
assert.equal(tooSmall.success, false);
assert.deepEqual([tooSmall.result.cols, tooSmall.result.rows], [2, 1]);

const tall = await call("resize numbers row to 1x2", {
  action: "resize",
  cardId: numbers.result.cardId,
  cols: 1,
  rows: 2,
});
assert.equal(tall.success, true);

const both = await call("refuse trend with progress", {
  action: "add",
  title: "Both",
  number: "1",
  trend: [1, 2],
  progress: { value: 1, max: 2 },
});
assert.equal(both.success, false);
assert.equal(both.result.error, "Give trend or progress, not both.");

const orphan = await call("refuse change with no number", {
  action: "add",
  title: "Orphan",
  text: "x",
  change: { text: "1", direction: "up", tone: "good" },
});
assert.equal(orphan.success, false);
assert.equal(orphan.result.error, "Give caption, change, trend and progress only with number.");

const single = await call("refuse numbers with one item", {
  action: "add",
  title: "Single",
  numbers: [{ value: "1", label: "One" }],
});
assert.equal(single.success, false);
assert.deepEqual(single.result.schemaError, ["numbers"]);

const listed = await call("list", { action: "list" });
const byId = (id: string | undefined) => listed.result.cards?.find((entry) => entry.cardId === id);
assert.equal(byId(trend.result.cardId)?.trend, undefined);
assert.equal(byId(trend.result.cardId)?.refresh, undefined);
assert.ok((byId(change.result.cardId)?.preview?.length ?? 0) > 0);
assert.ok((byId(change.result.cardId)?.preview?.length ?? 0) <= 200);
assert.deepEqual(
  (await call("list change card", { action: "list", cardId: change.result.cardId })).result.card?.change,
  {
    text: "18%",
    direction: "up",
    tone: "good",
  },
);
assert.equal(
  (await call("list trend card", { action: "list", cardId: trend.result.cardId })).result.card?.trend?.length,
  8,
);
assert.equal(
  (await call("list ring card", { action: "list", cardId: ring.result.cardId })).result.card?.progress?.shape,
  "ring",
);
assert.equal(
  (await call("list numbers card", { action: "list", cardId: numbers.result.cardId })).result.card?.numbers?.length,
  4,
);

const refreshedStat = await call("refresh number from JSON", {
  action: "add",
  title: "Open tickets",
  number: "0",
  refresh: printing({
    number: "7",
    caption: "Since Monday",
    change: { text: "2 more", direction: "up", tone: "bad" },
    trend: [3, 4, 5, 7],
  }),
});
assert.equal(refreshedStat.success, true);
assert.equal(refreshedStat.result.firstUpdate, "done");
assert.deepEqual(card(refreshedStat.result.cardId).body, {
  kind: "stat",
  value: "7",
  caption: "Since Monday",
  change: { text: "2 more", direction: "up", tone: "bad" },
  trend: [3, 4, 5, 7],
});

const refreshedNumbers = await call("refresh numbers from JSON", {
  action: "add",
  title: "Inbox",
  numbers: [
    { value: "0", label: "Unread" },
    { value: "0", label: "Flagged" },
  ],
  refresh: printing({
    numbers: [
      { value: "128", label: "Unread" },
      { value: "9", label: "Flagged" },
    ],
  }),
});
assert.equal(refreshedNumbers.success, true);
assert.deepEqual(card(refreshedNumbers.result.cardId).body, {
  kind: "numbers",
  items: [
    { value: "128", label: "Unread" },
    { value: "9", label: "Flagged" },
  ],
});

assert.equal(refreshedNumbers.result.notShown, undefined);

const inboxId = refreshedNumbers.result.cardId;
const inboxItems = [
  { value: "131", label: "Unread" },
  { value: "8", label: "Flagged" },
];
const captioned = await call("update numbers and name the fields that the card does not show", {
  action: "update",
  cardId: inboxId,
  refresh: printing({ kind: "numbers", numbers: inboxItems, caption: "Since Monday", updatedAt: 5 }),
});
assert.equal(captioned.result.firstUpdate, "done");
assert.match(captioned.result.notShown ?? "", /does not show these fields of the output: caption, updatedAt\./);
assert.deepEqual(card(inboxId).body, { kind: "numbers", items: inboxItems });
assert.equal(card(inboxId).refresh?.failure, undefined);
const secretField = `sk-proj-${"a1B2".repeat(12)}`;
const manyFields = await call("mask and limit the fields that the card does not show", {
  action: "update",
  cardId: inboxId,
  refresh: printing({ numbers: inboxItems, [secretField]: 1, ["b".repeat(90)]: 1, c: 1, d: 1, e: 1, f: 1, g: 1 }),
});
assert.equal(manyFields.result.firstUpdate, "done");
assert.ok(!manyFields.result.notShown?.includes("a1B2"));
assert.ok(!manyFields.result.notShown?.includes("b".repeat(41)));
assert.match(manyFields.result.notShown ?? "", /, c, d, e and 2 more\./);
const numbersRule = /numbers: 2 to 4 items, each with only a value and a label\. It shows no caption or other field\./;
for (const [step, numbers] of [
  ["one item", inboxItems.slice(0, 1)],
  ["five items", Array.from({ length: 5 }, () => inboxItems[0])],
  ["an item with a caption", inboxItems.map((item) => ({ ...item, caption: "Since Monday" }))],
] satisfies [string, unknown][]) {
  const unfit = await call(`keep the numbers and give the rule for ${step}`, {
    action: "update",
    cardId: inboxId,
    refresh: printing({ numbers }),
  });
  assert.match(unfit.result.firstUpdateFailed ?? "", numbersRule);
  assert.deepEqual(card(inboxId).body, { kind: "numbers", items: inboxItems });
  const failedNumbers = await call(`list the failed numbers for ${step}`, { action: "list", cardId: inboxId });
  assert.match(failedNumbers.result.card?.refresh?.lastRunFailed ?? "", numbersRule);
}
await call("show the numbers again", { action: "update", cardId: inboxId, refresh: printing({ numbers: inboxItems }) });
const misspelled = await call("refuse a misspelled field of a number card", {
  action: "add",
  title: "Misspelled",
  number: "0",
  refresh: printing({ number: "7", captoin: "Since Monday" }),
});
assert.ok(misspelled.result.firstUpdateFailed);
await call("remove the misspelled card", { action: "remove", cardId: misspelled.result.cardId });

const plainLines = await call("refresh number from plain lines", {
  action: "add",
  title: "Leads found",
  number: "0",
  refresh: { command: "printf '1,240\\nSince Monday\\n'", everySeconds: 3600 },
});
assert.equal(plainLines.success, true);
assert.deepEqual(card(plainLines.result.cardId).body, { kind: "stat", value: "1,240", caption: "Since Monday" });

const jsonNumbers = await call("refresh numbers given as JSON numbers", {
  action: "add",
  title: "Open issues",
  number: "0",
  refresh: printing({ number: 12, caption: "On GitHub" }),
});
assert.equal(jsonNumbers.result.firstUpdate, "done");
assert.deepEqual(card(jsonNumbers.result.cardId).body, { kind: "stat", value: "12", caption: "On GitHub" });

const otherJson = await call("keep other JSON output as the value", {
  action: "add",
  title: "Health",
  number: "?",
  refresh: printing({ status: "ok" }),
});
assert.equal(otherJson.result.firstUpdate, "done");
assert.deepEqual(card(otherJson.result.cardId).body, { kind: "stat", value: '{"status":"ok"}' });
await call("remove health card", { action: "remove", cardId: otherJson.result.cardId });

const badJson = await call("refuse refresh JSON that does not fit", {
  action: "add",
  title: "Broken",
  numbers: [
    { value: "1", label: "A" },
    { value: "2", label: "B" },
  ],
  refresh: printing({ numbers: [{ value: "1" }] }),
});
assert.equal(badJson.success, true);
assert.notEqual(badJson.result.firstUpdate, "done");
assert.deepEqual(card(badJson.result.cardId).body, {
  kind: "numbers",
  items: [
    { value: "1", label: "A" },
    { value: "2", label: "B" },
  ],
});
await call("remove broken card", { action: "remove", cardId: badJson.result.cardId });

const taskList = join(workspace, "tasks.txt");
const textCardRule =
  /text card takes Markdown, not JSON. It needs at least one line and at most 64 KiB, and shows only the first 2,000 characters.*"No open tasks".*exit with an error/;
writeFileSync(taskList, "- Pay invoice\n- Call Ana\n");
const tasks = await call("add a text card from a list", {
  action: "add",
  title: "Open tasks",
  text: "Loading",
  refresh: { command: "cat tasks.txt", everySeconds: 3600 },
});
const tasksId = tasks.result.cardId;
assert.ok(tasksId);
assert.equal(tasks.result.firstUpdate, "done");
const shownTasks = { kind: "text", text: "- Pay invoice\n- Call Ana" };
assert.deepEqual(card(tasksId).body, shownTasks);
for (const [step, output] of [
  ["an empty list", ""],
  ["blank lines", "\n  \n"],
  ["more than 64 KiB", "x".repeat(64 * 1024 + 1)],
] satisfies [string, string][]) {
  writeFileSync(taskList, output);
  const unfit = await call(`tell the agent the text card rule for ${step}`, {
    action: "update",
    cardId: tasksId,
    refresh: { command: "cat tasks.txt", everySeconds: 3600 },
  });
  assert.match(unfit.result.firstUpdateFailed ?? "", textCardRule);
  assert.deepEqual(card(tasksId).body, shownTasks);
  const failedTasks = await call(`list the failed update for ${step}`, { action: "list", cardId: tasksId });
  assert.match(failedTasks.result.card?.refresh?.lastRunFailed ?? "", textCardRule);
}
writeFileSync(taskList, "x".repeat(5_000));
const longTasks = await call("show the first 2,000 characters of a long list", {
  action: "update",
  cardId: tasksId,
  refresh: { command: "cat tasks.txt", everySeconds: 3600 },
});
assert.equal(longTasks.result.firstUpdate, "done");
assert.deepEqual(card(tasksId).body, { kind: "text", text: "x".repeat(2_000) });
writeFileSync(taskList, "");
const emptyTasks = {
  command: "tasks=$(cat tasks.txt) || exit 1; echo \"$tasks\" | grep . || echo 'No open tasks'",
  everySeconds: 3600,
};
const noTasks = await call("show the line that the agent chose for an empty list", {
  action: "update",
  cardId: tasksId,
  refresh: emptyTasks,
});
assert.equal(noTasks.result.firstUpdate, "done");
assert.deepEqual(card(tasksId).body, { kind: "text", text: "No open tasks" });
assert.equal(card(tasksId).refresh?.failure, undefined);
rmSync(taskList);
const unreadTasks = await call("keep the last content when the source cannot be read", {
  action: "update",
  cardId: tasksId,
  refresh: emptyTasks,
});
assert.match(unreadTasks.result.firstUpdateFailed ?? "", /exited with an error/);
assert.deepEqual(card(tasksId).body, { kind: "text", text: "No open tasks" });
assert.equal(card(tasksId).refresh?.failure, "exit");
await call("remove the tasks card", { action: "remove", cardId: tasksId });

const revenue = await call("add the original revenue card", {
  action: "add",
  title: "Revenue",
  number: "$7,800",
  refresh: printing({ number: "$7,800" }),
});
const revenueId = revenue.result.cardId;
assert.ok(revenueId);
const original = card(revenueId);
assert.ok(original.body.kind === "stat");
const readings = { number: "$7,800", trend: [6400, 7100, 7800] };
const dated = { labels: ["Apr 12", "Apr 13", "Apr 14"], unit: "$", variant: "area", decimals: 0 } satisfies z.input<
  typeof dashboardToolSchema.shape.sparkline
>;
const update = { action: "update", cardId: revenueId, ...readings } as const;
for (const [step, invalid] of [
  ["missing trend", { trend: undefined, sparkline: dated }],
  ["empty settings", { sparkline: {} }],
  ["missing label", { sparkline: { labels: ["12", "13"] } }],
  ["blank label", { sparkline: { labels: ["12", "  ", "14"] } }],
  ["negative decimals", { sparkline: { decimals: -1 } }],
] satisfies [string, Partial<z.input<typeof dashboardToolSchema>>][]) {
  const refused = await call(`refuse ${step}`, { ...update, ...invalid });
  assert.equal(refused.success, false);
  assert.deepEqual(card(revenueId), original);
}
const enhanced = await call("add a sparkline to the same revenue card", { ...update, sparkline: dated });
assert.ok(enhanced.success);
assert.equal(card(revenueId).cols, original.cols);
assert.equal(card(revenueId).rows, original.rows);
const detailed = await call("read the dated trend", { action: "list", cardId: revenueId });
assert.deepEqual(detailed.result.card?.sparkline, dated);
assert.deepEqual(detailed.result.card?.trend, readings.trend);
assert.equal(storedVersion(join(userData, DASHBOARD_FILE)), 3);
const updated = {
  number: "$8,100",
  trend: [7100, 7800, 8100],
  sparkline: { ...dated, labels: ["Apr 13", "Apr 14", "Apr 15"], variant: "bar" },
};
const refreshed = await call("update the dates, readings and style together", {
  action: "update",
  cardId: revenueId,
  refresh: printing(updated),
});
assert.equal(refreshed.result.firstUpdate, "done");
const refreshedBody = { kind: "stat", value: updated.number, trend: updated.trend, sparkline: updated.sparkline };
assert.deepEqual(card(revenueId).body, refreshedBody);
const refusedRefresh = await call("retain the readings after a truncated refresh", {
  action: "update",
  cardId: revenueId,
  refresh: printing({ ...updated, trend: [1, 2] }),
});
assert.notEqual(refusedRefresh.result.firstUpdate, "done");
assert.deepEqual(card(revenueId).body, refreshedBody);
await runCauseEffect(store.flush());
const reloaded = new DashboardStore(join(userData, DASHBOARD_FILE));
await runCauseEffect(reloaded.initialize());
assert.deepEqual(reloaded.getSnapshot(), store.getSnapshot());
await call("remove the sparkline and restore the old number format", {
  action: "update",
  cardId: revenueId,
  number: original.body.value,
  refresh: null,
});
assert.deepEqual(card(revenueId).body, original.body);
await call("remove the test revenue card", { action: "remove", cardId: revenueId });

const untabbed = await call("list cards with no tabs", { action: "list" });
assert.equal(untabbed.result.tabs, undefined);
assert.ok(untabbed.result.cards?.every((listed) => listed.tab === undefined));
const grouped = await call("add a card in a new tab", {
  action: "add",
  title: "Uptime",
  number: "99.98%",
  tab: "Servers",
  refresh: printing({ number: "99.98%" }),
});
const groupedId = grouped.result.cardId;
const serversTab = store.getSnapshot().tabs?.[0];
assert.equal(serversTab?.name, "Servers");
assert.equal(card(groupedId).tabId, serversTab?.id);
const second = await call("use the same tab with other letter case", {
  action: "add",
  title: "Disk",
  number: "412 GB",
  tab: "servers",
  refresh: printing({ number: "412 GB" }),
});
assert.equal(store.getSnapshot().tabs?.length, 1);
assert.equal(card(second.result.cardId).tabId, serversTab?.id);
const listedTabs = await call("list the tabs", { action: "list" });
assert.deepEqual(listedTabs.result.tabs, ["Overview", "Servers"]);
assert.equal(listedTabs.result.cards?.find((listed) => listed.cardId === groupedId)?.tab, "Servers");
const parallel = await Promise.all(
  ["Plays", "Follows"].map((title) =>
    call(`add ${title} to the same new tab at the same time`, {
      action: "add",
      title,
      number: "1",
      tab: "Podcast",
      refresh: printing({ number: "1" }),
    }),
  ),
);
const podcastTabs = store.getSnapshot().tabs?.filter((tab) => tab.name === "Podcast") ?? [];
assert.equal(podcastTabs.length, 1);
for (const { result } of parallel) {
  assert.equal(card(result.cardId).tabId, podcastTabs[0]?.id);
  await call("remove a parallel card", { action: "remove", cardId: result.cardId });
}
await runCauseEffect(store.mutate({ type: "remove-tab", tabId: podcastTabs[0]?.id ?? "" }));
const updatedAt = card(groupedId).updatedAt;
await call("move the card to Overview", { action: "update", cardId: groupedId, tab: "Overview" });
assert.equal(card(groupedId).tabId, undefined);
assert.equal(card(groupedId).updatedAt, updatedAt);
const blankTab = await call("refuse a blank tab", { action: "update", cardId: groupedId, tab: " " });
assert.equal(blankTab.success, false);
const misplaced = await call("refuse tab with move", { action: "move", cardId: groupedId, tab: "Servers" });
assert.equal(misplaced.success, false);
await runCauseEffect(refresher.runNow(second.result.cardId ?? ""));
assert.equal(card(second.result.cardId).tabId, serversTab?.id);
await runCauseEffect(store.flush());
assert.equal(storedVersion(join(userData, DASHBOARD_FILE)), 5);
const tabStore = new DashboardStore(join(userData, DASHBOARD_FILE));
await runCauseEffect(tabStore.initialize());
assert.deepEqual(tabStore.getSnapshot(), store.getSnapshot());
await runCauseEffect(tabStore.removeAgent(agentId));
assert.deepEqual(tabStore.getSnapshot().tabs, store.getSnapshot().tabs);
await runCauseEffect(store.mutate({ type: "remove-tab", tabId: serversTab?.id ?? "" }));
assert.equal(card(second.result.cardId).tabId, undefined);
assert.deepEqual(store.getSnapshot().tabs, []);
steps.push({ step: "a deleted tab keeps its cards", success: true, result: {} });
await call("remove the uptime card", { action: "remove", cardId: groupedId });
await call("remove the disk card", { action: "remove", cardId: second.result.cardId });

refresher.start();
const sheetCard = await call("add a filtered sheet total card", {
  action: "add",
  title: "Sheet balance",
  tab: "Finance",
  number: "all",
  refresh: {
    command:
      'm="$OPENBOT_FILTER_MONTH"; [ -z "$m" ] && m=all; s="$OPENBOT_FILTER_STREAM"; [ -z "$s" ] && s=all; printf "%s\\n%s" "$m" "$s"',
    everySeconds: 3600,
  },
});
assert.equal(sheetCard.success, true);
assert.equal(sheetCard.result.firstUpdate, "done");
const sheetCardId = sheetCard.result.cardId ?? "";
assert.deepEqual(card(sheetCardId).body, { kind: "stat", value: "all", caption: "all" });

const monthFilter = await call("add a month filter on Finance tab", {
  action: "set-filter",
  tab: "Finance",
  filter: { key: "month", label: "Month", kind: "month", value: "2026-11" },
});
assert.equal(monthFilter.success, true);
assert.equal(monthFilter.result.filter?.envVar, "OPENBOT_FILTER_MONTH");
assert.equal(monthFilter.result.filter?.value, "2026-11");

const streamFilter = await call("add a custom select filter on Finance tab", {
  action: "set-filter",
  tab: "Finance",
  filter: {
    key: "stream",
    label: "Stream",
    kind: "select",
    options: ["Income", "Costs"],
    value: "Costs",
  },
});
assert.equal(streamFilter.success, true);
assert.equal(streamFilter.result.filter?.envVar, "OPENBOT_FILTER_STREAM");
assert.equal(storedVersion(join(userData, DASHBOARD_FILE)), 6);

const reloadedFilterStore = new DashboardStore(join(userData, DASHBOARD_FILE));
await runCauseEffect(reloadedFilterStore.initialize());
assert.deepEqual(reloadedFilterStore.getSnapshot(), store.getSnapshot());

const refreshedWithFilter = await runCauseEffect(refresher.runNow(sheetCardId));
assert.equal(refreshedWithFilter.outcome, "ok");
assert.deepEqual(card(sheetCardId).body, { kind: "stat", value: "2026-11", caption: "Costs" });

const waitForBody = async (expectedValue: string, expectedCaption: string) => {
  const deadline = Date.now() + 5_000;
  while (Date.now() < deadline) {
    const body = card(sheetCardId).body;
    if (body.kind === "stat" && body.value === expectedValue && body.caption === expectedCaption) return;
    await new Promise((resolveDelay) => setTimeout(resolveDelay, 25));
  }
  assert.deepEqual(card(sheetCardId).body, { kind: "stat", value: expectedValue, caption: expectedCaption });
};

await runCauseEffect(
  store.mutate({ type: "set-filter", filterId: monthFilter.result.filter?.filterId ?? "", value: "2026-12" }),
);
await waitForBody("2026-12", "Costs");

const updatedStream = await call("agent updates select options and resets removed active value", {
  action: "set-filter",
  tab: "Finance",
  filter: { key: "stream", options: ["Income", "Savings"] },
});
assert.equal(updatedStream.success, true);
assert.equal(updatedStream.result.filter?.value, null);
await waitForBody("2026-12", "all");

const relabeledStream = await call("agent changes the label, choices and value of a filter", {
  action: "set-filter",
  tab: "Finance",
  filter: { key: "stream", label: "Category", options: ["Income", "Costs"], value: "Costs" },
});
assert.equal(relabeledStream.result.filter?.filterId, streamFilter.result.filter?.filterId);
assert.equal(
  store.getSnapshot().filters?.find((entry) => entry.id === streamFilter.result.filter?.filterId)?.label,
  "Category",
);
for (const action of [
  { type: "add-filter", filterId: "f", key: "k", label: "L", kind: "year", value: null, tabId: null },
  { type: "update-filter", filterId: "f", label: "L" },
  { type: "remove-filter", filterId: "f" },
])
  assert.throws(() => parseDashboardAction(action));

const invalidYearMonth = await call("refuse pre-1900 month value", {
  action: "set-filter",
  tab: "Finance",
  filter: { key: "month", value: "0002-11" },
});
assert.equal(invalidYearMonth.success, false);
assert.match(JSON.stringify(invalidYearMonth), /YYYY-MM for month/u);
assert.equal(stepDashboardMonth("1900-01", -1), "1900-01");

const weekFilter = await call("add a week filter on Finance tab", {
  action: "set-filter",
  tab: "Finance",
  filter: { key: "week", label: "Week", kind: "week", value: "2026-W53" },
});
assert.equal(weekFilter.success, true);
assert.equal(weekFilter.result.filter?.envVar, "OPENBOT_FILTER_WEEK");
assert.equal(weekFilter.result.filter?.value, "2026-W53");
for (const value of ["2025-W53", "2026-W54", "2026-W00", "2026-W5", "2026-12"]) {
  const refused = await call(`refuse week value ${value}`, {
    action: "set-filter",
    tab: "Finance",
    filter: { key: "week", value },
  });
  assert.equal(refused.success, false);
  assert.match(JSON.stringify(refused), /YYYY-Www \(ISO week\) for week/u);
}
const reloadedWeekStore = new DashboardStore(join(userData, DASHBOARD_FILE));
await runCauseEffect(reloadedWeekStore.initialize());
assert.deepEqual(reloadedWeekStore.getSnapshot(), store.getSnapshot());
const removedWeek = await call("remove the week filter", {
  action: "remove-filter",
  tab: "Finance",
  filter: { key: "week" },
});
assert.equal(removedWeek.success, true);

const monthOnlySpec = parseChatChart("type: bar\nMonth,Orders\nOct,10\nNov,20");
const monthOnlyFiltered = filterDashboardChart(monthOnlySpec, [
  { id: "m", key: "month", label: "Month", kind: "month", value: "2019-11" },
]);
assert.equal(monthOnlyFiltered.filtered, false);

const scatterSpec = parseChatChart("type: scatter\nX,Y\n1950,10\n2500,20");
const scatterFiltered = filterDashboardChart(scatterSpec, [
  { id: "y", key: "year", label: "Year", kind: "year", value: "2026" },
]);
assert.equal(scatterFiltered.filtered, false);
assert.equal(scatterFiltered.spec?.rows.length, 2);

const forecastSpec = parseChatChart(
  "type: line\nforecastAfter: 2026-11\nMonth,Orders\n2026-10,10\n2026-11,20\n2026-12,30",
);
const forecastOnly = filterDashboardChart(forecastSpec, [
  { id: "m", key: "month", label: "Month", kind: "month", value: "2026-12" },
]);
assert.equal(forecastOnly.filtered, true);
assert.equal(forecastOnly.spec?.forecastAfter, -1);

const viewedSpec = parseChatChart("type: bar\nviews: true\nRegion,Month,Amount\nEU,2025-11,10\nUS,2026-12,20");
const viewedFiltered = filterDashboardChart(viewedSpec, [
  { id: "y", key: "year", label: "Year", kind: "year", value: "2026" },
]);
assert.equal(viewedFiltered.empty, false);
assert.equal(viewedFiltered.spec?.views?.length, 1);
assert.equal(viewedFiltered.spec?.views?.[0]?.label, "US");

const dateViewSpec = parseChatChart(
  "type: bar\nviews: true\nMonth,Category,Amount\n2025-11,Rent,100\n2026-12,Food,200",
);
const dateViewFiltered = filterDashboardChart(dateViewSpec, [
  { id: "y", key: "year", label: "Year", kind: "year", value: "2026" },
]);
assert.equal(dateViewFiltered.empty, false);
assert.equal(dateViewFiltered.spec?.views?.length, 1);
assert.equal(dateViewFiltered.spec?.views?.[0]?.label, "2026-12");

let slowRuns = 0;
const raceStore = new DashboardStore(join(scratch, "race", DASHBOARD_FILE));
await runCauseEffect(raceStore.initialize());
const raceRefresher = new DashboardRefresher({
  store: raceStore,
  context: () => Effect.succeed({ cwd: workspace, env: dashboardCommandEnvironment(process.env.PATH ?? null) }),
  runCommand: ({ context, signal }) =>
    new Promise<string>((resolveCmd, rejectCmd) => {
      slowRuns += 1;
      const month = context.env.OPENBOT_FILTER_MONTH || "all";
      const delayMs = month === "2026-10" ? 200 : 10;
      const timer = setTimeout(() => resolveCmd(`${month}\nfrom-race`), delayMs);
      signal.addEventListener("abort", () => {
        clearTimeout(timer);
        rejectCmd(Object.assign(new Error("aborted"), { killed: true }));
      });
    }),
});
await runCauseEffect(
  raceStore.mutate({
    type: "add",
    card: {
      id: "race-card",
      agentId,
      title: "Race",
      body: { kind: "stat", value: "init" },
      refresh: { command: "echo race", everySeconds: 3600 },
    },
  }),
);
raceRefresher.start();
await runCauseEffect(
  raceStore.mutate({
    type: "put-filter",
    filter: { id: "race-month", key: "month", label: "Month", kind: "month", value: "2026-10" },
  }),
);
await new Promise((resolveDelay) => setTimeout(resolveDelay, 220));
await runCauseEffect(raceStore.mutate({ type: "set-filter", filterId: "race-month", value: "2026-11" }));
const raceDeadline = Date.now() + 3_000;
while (Date.now() < raceDeadline) {
  const b = raceStore.getSnapshot().cards[0]?.body;
  if (b?.kind === "stat" && b.value === "2026-11") break;
  await new Promise((resolveDelay) => setTimeout(resolveDelay, 25));
}
assert.deepEqual(raceStore.getSnapshot().cards[0]?.body, { kind: "stat", value: "2026-11", caption: "from-race" });
assert.ok(slowRuns >= 2);
await runCauseEffect(raceRefresher.dispose());

const limitStore = new DashboardStore(join(scratch, "limit", DASHBOARD_FILE));
await runCauseEffect(limitStore.initialize());
for (let index = 0; index < 16; index += 1) {
  await runCauseEffect(
    limitStore.mutate({
      type: "put-filter",
      filter: { id: `f-${index}`, key: `k_${index}`, label: `Filter ${index}`, kind: "year", value: null },
    }),
  );
}
await assert.rejects(() =>
  runCauseEffect(
    limitStore.mutate({
      type: "put-filter",
      filter: { id: "f-over", key: "k_over", label: "Over", kind: "year", value: null },
    }),
  ),
);

const sheetChart = await call("add a sheet chart card", {
  action: "add",
  title: "Income vs Costs",
  tab: "Finance",
  chart: [
    "type: bar",
    "Month,Income,Costs",
    "2025-12,5000,3200",
    "2026-10,5900,3450",
    "2026-11,6400,3800",
    "2026-12,7100,4050",
  ].join("\n"),
  refresh: {
    command:
      'printf "%s\\n" "type: bar" "Month,Income,Costs" "2025-12,5000,3200" "2026-10,5900,3450" "2026-11,6400,3800" "2026-12,7100,4050"',
    everySeconds: 3600,
  },
});
assert.equal(sheetChart.success, true);
const financeTabId = store.getSnapshot().tabs?.find((tab) => tab.name === "Finance")?.id;
const financeFilters = (store.getSnapshot().filters ?? []).filter((filter) => filter.tabId === financeTabId);
const chartSpec = dashboardCardChart(card(sheetChart.result.cardId));
const filtered = filterDashboardChart(chartSpec, financeFilters);
assert.equal(filtered.filtered, true);
assert.equal(filtered.empty, false);
assert.deepEqual(filtered.spec?.columns, ["Month", "Costs"]);
assert.deepEqual(filtered.spec?.rows, [["2026-12", 4050]]);
assert.deepEqual(filtered.palette, ["Income", "Costs"]);
assert.ok(chartSpec);
const focused = filterDashboardChart(chartSpec, financeFilters, { focus: true });
assert.equal(focused.focus, "2026-12");
assert.deepEqual(focused.spec?.columns, ["Month", "Costs"]);
const focusMonth = (value: string): DashboardFilter => ({ id: "m", key: "m", label: "M", kind: "month", value });
const focusYear: DashboardFilter = { id: "y", key: "y", label: "Y", kind: "year", value: "2026" };
const focusedMonth = filterDashboardChart(chartSpec, [focusMonth("2026-11")], { focus: true });
assert.equal(focusedMonth.focus, "2026-11");
assert.deepEqual(focusedMonth.spec?.rows, chartSpec.rows);
const focusedInYear = filterDashboardChart(chartSpec, [focusMonth("2026-11"), focusYear], { focus: true });
assert.equal(focusedInYear.focus, "2026-11");
assert.deepEqual(
  focusedInYear.spec?.rows.map((row) => row[0]),
  ["2026-10", "2026-11", "2026-12"],
);
assert.equal(filterDashboardChart(chartSpec, [focusMonth("2025-12"), focusYear], { focus: true }).empty, true);
assert.equal(filterDashboardChart(chartSpec, [focusMonth("2026-01")], { focus: true }).empty, true);
const english: DashboardDateFormat = {
  date: (date, options) => date.toLocaleDateString("en-US", options),
  dateRange: (from, to, options) => new Intl.DateTimeFormat("en-US", options).formatRange(from, to),
};
const periodsIn = (text: string) => formatDashboardPeriodsIn(text, english).replace(/[\u2009\u202f]/gu, " ");
assert.equal(periodsIn("2026-12 · net"), "Dec 2026 · net");
assert.equal(periodsIn("2026-12-05, INV-2026-12"), "2026-12-05, INV-2026-12");
assert.equal(periodsIn("Net of 2026-W50"), "Net of Dec 7 – 13, 2026");
assert.equal(formatDashboardPeriod("2026-11-30", english), "Nov 30, 2026");
assert.equal(formatDashboardPeriodTick("2026-11-30", english), "Nov 30");
assert.equal(formatDashboardPeriodTick("2026-W49", english), "Nov 30");
assert.equal(formatDashboardPeriodTick("2026-02-30", english), "2026-02-30");
assert.equal(periodsIn("2026-W53 · net, 2025-W53"), "Dec 28, 2026 – Jan 3, 2027 · net, 2025-W53");
const dailySpec = parseChatChart("type: bar\nDay,Orders\n2026-10-31,1\n2026-11-01,2\n2026-11-02,3");
const dailyFiltered = filterDashboardChart(dailySpec, [focusMonth("2026-10")], { focus: true });
assert.equal(dailyFiltered.focus, undefined);
assert.equal(dailyFiltered.spec?.rows.length, 1);
assert.deepEqual(dashboardChartPeriods(chartSpec), ["2025-12", "2026-10", "2026-11", "2026-12"]);

const syncMonth: DashboardFilter = { id: "m", key: "month", label: "Month", kind: "month", value: "2026-11" };
const syncYear: DashboardFilter = { id: "y", key: "year", label: "Year", kind: "year", value: "2026" };
const syncSelect: DashboardFilter = { id: "s", key: "s", label: "S", kind: "select", value: null, options: [] };
const syncFilters = orderDashboardFilters([syncSelect, syncYear, syncMonth]);
assert.deepEqual(
  syncFilters.map((filter) => filter.id),
  ["m", "y", "s"],
);
assert.deepEqual(dashboardFilterChanges(syncFilters, syncYear, "2025"), [
  { filterId: "y", value: "2025" },
  { filterId: "m", value: "2025-11" },
]);
assert.deepEqual(dashboardFilterChanges(syncFilters, syncMonth, "2027-01"), [
  { filterId: "m", value: "2027-01" },
  { filterId: "y", value: "2027" },
]);
assert.deepEqual(dashboardFilterChanges(syncFilters, syncMonth, "2026-10"), [{ filterId: "m", value: "2026-10" }]);
assert.deepEqual(dashboardFilterChanges(syncFilters, syncYear, null), [{ filterId: "y", value: null }]);

const focusWeek = (value: string | null): DashboardFilter => ({ id: "w", key: "w", label: "W", kind: "week", value });
const firstCells = (result: ReturnType<typeof filterDashboardChart>) => result.spec?.rows.map((row) => row[0]);
const yearEndDays = parseChatChart(
  "type: bar\nDay,Orders\n2026-12-27,1\n2026-12-28,2\n2026-12-31,3\n2027-01-03,4\n2027-01-04,5",
);
const fullWeek = ["2026-12-28", "2026-12-31", "2027-01-03"];
assert.deepEqual(firstCells(filterDashboardChart(yearEndDays, [focusWeek("2026-W53")])), fullWeek);
assert.deepEqual(
  firstCells(
    filterDashboardChart(yearEndDays, [focusYear, focusMonth("2026-12"), focusWeek("2026-W53")], { focus: true }),
  ),
  fullWeek,
);
assert.ok(yearEndDays);
assert.equal(filterDashboardChart(yearEndDays, [focusMonth("2026-11"), focusWeek("2026-W53")]).empty, true);
assert.deepEqual(dashboardChartPeriods(yearEndDays), ["2026-12", "2026-W52", "2026-W53", "2027-01", "2027-W01"]);
assert.equal(filterDashboardChart(chartSpec, [focusWeek("2026-W50")]).filtered, false);
const weeklySpec = parseChatChart("type: bar\nWeek,Orders\n2026-W48,1\n2026-W49,2\n2026-W50,3\n2026-W53,4");
const focusedWeek = filterDashboardChart(weeklySpec, [focusWeek("2026-W50"), focusMonth("2026-12")], { focus: true });
assert.equal(focusedWeek.focus, "2026-W50");
assert.deepEqual(firstCells(focusedWeek), ["2026-W49", "2026-W50", "2026-W53"]);
const mondaySpec = parseChatChart("type: line\nWeek,Orders\n2026-11-30,1\n2026-12-07,2\n2026-12-14,3");
assert.equal(filterDashboardChart(mondaySpec, [focusWeek("2026-W50")], { focus: true }).focus, "2026-12-07");
const yearEndMonday = filterDashboardChart(mondaySpec, [focusWeek("2026-W49"), focusMonth("2026-12")], { focus: true });
assert.equal(yearEndMonday.empty, false);
assert.equal(yearEndMonday.focus, "2026-11-30");
assert.deepEqual(firstCells(yearEndMonday), firstCells(filterDashboardChart(mondaySpec, [])));
for (const [source, week, month, focus] of [
  ["2026-11-30,1\n2026-12-14,2\n2026-12-28,3", "2026-W49", "2026-12", "2026-11-30"],
  ["2026-11-30,1\n2026-12-08,2\n2026-12-17,3", "2026-W49", "2026-12", "2026-11-30"],
  ["2026-12-04,1\n2026-12-18,2\n2027-01-01,3", "2026-W53", "2026-12", "2027-01-01"],
] as const) {
  const uneven = parseChatChart(`type: line\nDay,Orders\n${source}`);
  const active = [focusWeek(week), focusMonth(month), focusYear];
  const shown = filterDashboardChart(uneven, active, { focus: true });
  assert.equal(shown.focus, focus);
  assert.deepEqual(firstCells(shown), firstCells(filterDashboardChart(uneven, [])));
  assert.deepEqual(firstCells(filterDashboardChart(uneven, active)), [focus]);
}
const viewsSpec = parseChatChart(
  "type: line\nviews: on\nPlan,Month,Orders\nA,2026-11,1\nA,2026-12,2\nB,2026-11,3\nB,2026-12,4",
);
assert.ok(viewsSpec?.views);
const marked = {
  ...viewsSpec,
  markers: [{ row: 0, label: "Launch" }],
  views: viewsSpec.views.map((view) => ({ ...view, markers: [{ row: 0, label: "Launch" }] })),
};
const markedInDecember = filterDashboardChart(marked, [focusMonth("2026-12")]);
assert.deepEqual(firstCells(markedInDecember), ["2026-12"]);
assert.equal(markedInDecember.spec?.markers?.length ?? 0, 0);
for (const view of markedInDecember.spec?.views ?? []) {
  assert.deepEqual(
    view.rows.map((row) => row[0]),
    ["2026-12"],
  );
  assert.equal(view.markers?.length ?? 0, 0);
}
const mixedViews = parseChatChart(
  "type: bar\nviews: on\nmarks: bar line\nPlan,Month,Income,Costs\nA,2026-11,1,2\nA,2026-12,3,4\nB,2026-11,5,6\nB,2026-12,7,8",
);
assert.equal(mixedViews?.views?.[0]?.plot?.kind, "composed");
const streamSelect = (value: string): DashboardFilter => ({
  id: "s",
  key: "s",
  label: "S",
  kind: "select",
  value,
  options: ["Income", "Costs", "Savings"].map((option) => ({ value: option, label: option })),
});
const costsOnly = filterDashboardChart(mixedViews, [streamSelect("Costs")]);
assert.deepEqual(
  costsOnly.spec?.views?.map((view) => [view.plot, view.rows[0]]),
  [
    [{ kind: "composed", marks: ["line"] }, ["2026-11", 2]],
    [{ kind: "composed", marks: ["line"] }, ["2026-11", 6]],
  ],
);
assert.equal(filterDashboardChart(mixedViews, [streamSelect("Savings")]).empty, true);
const planSpec = parseChatChart("type: gantt\nTask,Start,End\nBuild,2026-12-01,2026-12-07\nTest,2026-12-14,2026-12-20");
assert.deepEqual(firstCells(filterDashboardChart(planSpec, [focusWeek("2026-W50")])), ["Build"]);

assert.equal(stepDashboardWeek("2026-W53", 1), "2027-W01");
assert.equal(stepDashboardWeek("2026-W01", -1), "2025-W52");
assert.equal(stepDashboardWeek("1900-W01", -1), "1900-W01");
for (const value of ["2020-W53", "2024-W01", "2026-W53", "9999-W52"])
  assert.equal(dashboardWeekAt(dashboardWeekIndex(value) ?? 0), value);

const weekSync = (week: string | null, month: string | null, year: string | null) => [
  focusWeek(week),
  { ...syncMonth, value: month },
  { ...syncYear, value: year },
];
const changed = (filters: DashboardFilter[], id: string, value: string) =>
  dashboardFilterChanges(filters, filters.find((entry) => entry.id === id) ?? syncMonth, value).map((change) => [
    change.filterId,
    change.value,
  ]);
assert.deepEqual(changed(weekSync(null, "2026-11", "2025"), "w", "2026-W53"), [
  ["w", "2026-W53"],
  ["m", "2026-12"],
  ["y", "2026"],
]);
assert.deepEqual(changed(weekSync(null, null, null), "w", "2026-W53"), [["w", "2026-W53"]]);
assert.deepEqual(changed(weekSync("2026-W50", "2026-11", "2026"), "m", "2026-12"), [["m", "2026-12"]]);
assert.deepEqual(changed(weekSync("2026-W50", "2026-12", "2026"), "m", "2026-11"), [
  ["m", "2026-11"],
  ["w", null],
]);
assert.deepEqual(changed(weekSync("2026-W53", null, "2026"), "y", "2025"), [
  ["y", "2025"],
  ["w", "2025-W52"],
]);
assert.deepEqual(changed(weekSync("2026-W49", "2026-12", "2026"), "y", "2022"), [
  ["y", "2022"],
  ["m", "2022-12"],
  ["w", "2022-W49"],
]);

await runCauseEffect(store.mutate({ type: "clear-filters", tabId: financeTabId ?? null }));
const clearedRefresh = await runCauseEffect(refresher.runNow(sheetCardId));
assert.equal(clearedRefresh.outcome, "ok");
assert.deepEqual(card(sheetCardId).body, { kind: "stat", value: "all", caption: "all" });

const filterSecret = `ghp_${"a1B2c3".repeat(6)}`;
const secretTabFilter = await call("add a filter with secrets in its texts", {
  action: "set-filter",
  tab: filterSecret,
  filter: { key: "token", label: filterSecret, kind: "select", options: [filterSecret, "Other"], value: filterSecret },
});
assert.equal(secretTabFilter.success, true);
assert.equal(store.getSnapshot().filters?.find((entry) => entry.key === "token")?.value, filterSecret);
const secretFilterList = await call("list masks the secrets of a filter and its tab", { action: "list" });
for (const shown of [secretTabFilter, secretFilterList]) assert.ok(!JSON.stringify(shown).includes(filterSecret));
await runCauseEffect(
  store.mutate({
    type: "remove-tab",
    tabId: store.getSnapshot().tabs?.find((entry) => entry.name === filterSecret)?.id ?? "",
  }),
);

const financeMonthFilterId = monthFilter.result.filter?.filterId ?? "";
const filterCount = store.getSnapshot().filters?.length ?? 0;
for (const id of ["", "no-such-filter"]) {
  const unknownFilter = await call(`refuse filter.id "${id}"`, {
    action: "set-filter",
    tab: "Finance",
    filter: { id, label: "Ghost", kind: "month" },
  });
  assert.equal(unknownFilter.success, false);
  assert.match(JSON.stringify(unknownFilter), /No filter has this filter\.id/u);
}
assert.equal(store.getSnapshot().filters?.length, filterCount);
assert.ok(
  await runCauseEffect(
    store.mutate({
      type: "set-filter",
      filterId: financeMonthFilterId,
      value: "2026-11",
    }),
  ),
);
const overviewMonth = await call("a filter key with no tab is on Overview", {
  action: "set-filter",
  filter: { key: "month", label: "Month", kind: "month", value: "2026-10" },
});
assert.notEqual(overviewMonth.result.filter?.filterId, financeMonthFilterId);
await call("remove the Overview filter by key", { action: "remove-filter", filter: { key: "month" } });
assert.equal(store.getSnapshot().filters?.find((entry) => entry.id === financeMonthFilterId)?.value, "2026-11");
assert.equal(store.getSnapshot().filters?.length, filterCount);
const productFilter = await call("add a filter with a Chinese label", {
  action: "set-filter",
  filter: { label: "产品", kind: "select", options: ["A", "B"] },
});
const regionFilter = await call("add a second filter with a Chinese label", {
  action: "set-filter",
  filter: { label: "地区", kind: "select", options: ["C", "D"] },
});
assert.equal(regionFilter.success, true);
assert.notEqual(productFilter.result.filter?.envVar, regionFilter.result.filter?.envVar);
assert.equal(store.getSnapshot().filters?.length, filterCount + 2);
const sharedKey = await call("refuse a filter key that another filter of the tab has", {
  action: "set-filter",
  filter: {
    id: productFilter.result.filter?.filterId,
    key: store.getSnapshot().filters?.find((entry) => entry.id === regionFilter.result.filter?.filterId)?.key,
  },
});
assert.equal(sharedKey.success, false);
for (const filter of [productFilter, regionFilter])
  await call("remove a filter with a Chinese label", {
    action: "remove-filter",
    filter: { id: filter.result.filter?.filterId },
  });

const removedMonth = await call("remove month filter", {
  action: "remove-filter",
  filter: { id: monthFilter.result.filter?.filterId },
});
assert.equal(removedMonth.success, true);
assert.equal(removedMonth.result.removed, true);
await call("remove stream filter by key", { action: "remove-filter", tab: "Finance", filter: { key: "stream" } });
assert.deepEqual(store.getSnapshot().filters, []);
await call("remove sheet balance card", { action: "remove", cardId: sheetCardId });
await call("remove sheet chart card", { action: "remove", cardId: sheetChart.result.cardId });
await runCauseEffect(store.mutate({ type: "remove-tab", tabId: financeTabId ?? "" }));
steps.push({
  step: "dashboard filters persist in v6, pass env vars to refresh, and filter charts",
  success: true,
  result: {},
});

await runCauseEffect(refresher.dispose());
await runCauseEffect(store.flush());
assert.equal(storedVersion(join(userData, DASHBOARD_FILE)), 2);

const plainStore = new DashboardStore(join(scratch, "plain", DASHBOARD_FILE));
await runCauseEffect(plainStore.initialize());
await runCauseEffect(
  plainStore.mutate({
    type: "add",
    card: { id: "plain-1", agentId, title: "Plain", body: { kind: "stat", value: "1" } },
  }),
);
await runCauseEffect(plainStore.flush());
assert.equal(storedVersion(join(scratch, "plain", DASHBOARD_FILE)), 1);
steps.push({ step: "store writes version 1 with no number forms", success: true, result: {} });

mkdirSync(OUT, { recursive: true });
const report = {
  userData: options["user-data"] ? userData : "temporary",
  agentId,
  cards: store.getSnapshot().cards.map(({ id, title, cols, rows, body }) => ({ id, title, cols, rows, body })),
  steps,
};
writeFileSync(join(OUT, "report.json"), `${JSON.stringify(report, null, 2)}\n`);
await rm(scratch, { recursive: true, force: true });
process.stdout.write(
  `dashboard number forms e2e: ${steps.length} steps passed, report in ${join(OUT, "report.json")}\n`,
);
process.exit(0);
