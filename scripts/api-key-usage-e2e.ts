import assert from "node:assert/strict";
import { mkdir, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import type {
  AccountUsageLimit,
  CustomProviderHarness,
  CustomProviderUsage,
  CustomProviderUsagePaths,
  SaveCustomProviderInput,
  SaveCustomProviderUsageInput,
} from "@openbot/contracts/ipc";
import { AGENT_PROVIDERS } from "@openbot/contracts/ipc";
import { sourceText } from "@openbot/i18n/source";
import { withUsageEvent } from "@openbot/team-client/plan-limits";
import { Effect } from "effect";
import { normalizeAccountUsage } from "../src/backend/agent/account-usage";
import { CustomProviderUsageReads } from "../src/backend/agent/custom-provider-usage-reads";
import { AgentService } from "../src/backend/agent-service";
import { AgentStore } from "../src/backend/agent-store";
import { readDeepSeekUsage, readOpenRouterUsage } from "../src/backend/api-key-usage";
import { customProviderUsageOfAnswer, readCustomProviderUsage } from "../src/backend/custom-provider-usage";
import { runCauseEffect } from "../src/backend/effect-boundary";
import { MailboxStore } from "../src/backend/mailbox-store";
import { type MistralConnection, readMistralUsage } from "../src/backend/mistral-usage";
import { OpenBotDatabase } from "../src/backend/openbot-database";
import { NO_PROVIDER_CREDENTIALS } from "../src/backend/provider-drivers";
import { createCustomProviderChanges } from "../src/main/custom-provider-changes";
import { CustomProviderStore } from "../src/main/custom-provider-store";
import { idleAgentBrowser } from "./provider-fakes/host";
import { waitFor } from "./wait-for";

const OUT = resolve(import.meta.dirname, "../.openbot-build/api-key-usage-e2e");
const OPENROUTER_KEY = "https://openrouter.ai/api/v1/key";
const OPENROUTER_CREDITS = "https://openrouter.ai/api/v1/credits";
const DEEPSEEK_BALANCE = "https://api.deepseek.com/user/balance";
const RESETS_AT = "2027-01-01T00:00:00.000Z";
const KEY = "fake-usage-key";
const CUSTOM_CREDITS = "https://api.experientiallabs.ai/api/v1/credits";
const BILLING = "https://billing.example.net/v1/budget";
const BILLING_TOKEN = "fake-billing-token";
const MINUTE = 60_000;

interface Answer {
  status: number;
  body: unknown;
  headers?: Record<string, string>;
}
type Answers = Readonly<Record<string, Answer>>;

let answers: Answers = {};
let sent: string[] = [];
let sentHeaders: Record<string, string> = { authorization: `Bearer ${KEY}` };
let redirect: RequestRedirect = "error";
const cases: { name: string; sent: readonly string[]; limit: AccountUsageLimit | null }[] = [];
let customReadings: CustomProviderUsage[] = [];
let passed = false;
const realFetch = globalThis.fetch;
globalThis.fetch = Object.assign(
  async (input: string | URL | Request, init?: RequestInit) => {
    const url = input instanceof Request ? input.url : String(input);
    const answer = answers[url];
    if (!answer) throw new Error(`Unexpected request to ${url}.`);
    const headers = new Headers(init?.headers);
    headers.delete("accept");
    assert.deepEqual(Object.fromEntries(headers), sentHeaders);
    assert.equal(init?.redirect, redirect, "a redirect must not carry the key to another host");
    sent.push(url);
    const body = typeof answer.body === "string" ? answer.body : JSON.stringify(answer.body);
    return new Response(body, { status: answer.status, headers: answer.headers ?? {} });
  },
  { preconnect: realFetch.preconnect },
);

const realNow = Date.now.bind(Date);
let skewMs = 0;
Date.now = () => realNow() + skewMs;
const root = await mkdtemp(join(tmpdir(), "openbot-api-key-usage-"));

const ok = (body: unknown) => ({ status: 200, body });
const refused = { status: 403, body: { error: { message: "refused" } } };
const openRouterKey = (data: object) =>
  ok({ data: { limit: null, limit_remaining: null, limit_reset: null, usage_monthly: 7.25, ...data } });

async function readLimit(name: string, read: typeof readOpenRouterUsage | typeof readDeepSeekUsage, next: Answers) {
  answers = next;
  sent = [];
  const limit = normalizeAccountUsage(await runCauseEffect(read(KEY))).limits[0] ?? null;
  cases.push({ name, sent, limit });
  return limit;
}

async function checkCustomProviderService(
  customProviders: CustomProviderStore,
  readout: SaveCustomProviderUsageInput,
  reading: CustomProviderUsage,
): Promise<void> {
  const userData = join(root, "user-data");
  const database = new OpenBotDatabase(userData);
  const store = new AgentStore(userData, root, database);
  const service = new AgentService({
    store,
    mailbox: new MailboxStore(userData, store.sharedRoot, database),
    browser: idleAgentBrowser,
    offProviders: AGENT_PROVIDERS.filter((provider) => provider !== "opencode"),
    credentials: {
      ...NO_PROVIDER_CREDENTIALS,
      customProviders: () => customProviders.configs(),
      customProviderUsage: () => customProviders.usageSources(),
    },
  });
  const changes = createCustomProviderChanges({
    service,
    customProviders,
    providerRuntimes: { startCustomProviderHarness: () => Effect.void },
  });
  let events = 0;
  service.on("event", (event) => {
    if (event.type === "custom-provider-usage-changed") events += 1;
  });
  const amounts = async () => (await runCauseEffect(service.getUsage())).customProviders;
  try {
    assert.equal(await amounts(), undefined, "a provider with no readout has no amounts");
    await runCauseEffect(changes.saveUsage(readout));
    await waitFor("the event after a save", () => events === 1, 5_000);
    assert.deepEqual(await amounts(), [reading], "the usage answer has the amounts after a save");
    await runCauseEffect(changes.removeUsage(readout.id));
    await waitFor("the event after a removal", () => events === 2, 5_000);
    assert.equal(await amounts(), undefined, "a removal takes the amounts away");
    assert.equal(events, 2, "an unchanged reading sends no event");
  } finally {
    await runCauseEffect(service.stop());
    database.close();
  }
}

async function checkCustomProviderUsage(): Promise<CustomProviderUsage[]> {
  redirect = "manual";
  const path = join(root, "custom-providers.json");
  const store = new CustomProviderStore({
    path,
    cipher: {
      canPersist: () => true,
      encrypt: (value) => Buffer.from(value, "utf8").reverse(),
      decrypt: (value) => Buffer.from(value).reverse().toString("utf8"),
    },
  });
  const provider: SaveCustomProviderInput = {
    id: "experiential-labs",
    name: "Experiential Labs",
    baseUrl: "https://api.experientiallabs.ai/v1",
    apiKey: KEY,
    models: [{ id: "labs-large", name: "Labs Large" }],
    headers: [],
  };
  const readout: SaveCustomProviderUsageInput = {
    id: provider.id,
    url: CUSTOM_CREDITS,
    label: null,
    unit: "USD",
    divideBy: 1,
    usesProviderKey: true,
    headers: [],
    paths: { remaining: null, used: "data.total_usage", total: "data.total_credits" },
  };
  const credits = { remaining: 82.58, used: 37.42, total: 120 };
  const creditsReading = { id: provider.id, name: provider.name, unit: "USD", ...credits };
  await runCauseEffect(store.load());
  await runCauseEffect(store.save(provider));

  answers = { [CUSTOM_CREDITS]: ok({ data: { total_credits: 120.0, total_usage: 37.42 } }) };
  await checkCustomProviderService(store, readout, creditsReading);
  sent = [];
  assert.deepEqual(
    await Effect.runPromise(readCustomProviderUsage(store.draftUsageSource(readout))),
    {
      amounts: credits,
      fields: [
        { path: "data.total_credits", value: 120 },
        { path: "data.total_usage", value: 37.42 },
      ],
    },
    "a test reads a readout that is not saved",
  );
  assert.equal(store.list()[0]?.usageReadout, null, "a test saves nothing");

  const oldKey = { name: "Authorization", value: "Bearer old\nkey" };
  const unsent = await Effect.runPromise(
    Effect.flip(readCustomProviderUsage({ ...store.draftUsageSource(readout), headers: [oldKey] })),
  );
  assert.equal(unsent.message, sourceText("error.provider.headerValueCharacter"), "an error never has the key");
  assert.deepEqual(sent, [CUSTOM_CREDITS], "a key that a header cannot hold is not sent");

  const off = new Set<CustomProviderHarness>();
  let changes = 0;
  const reads = new CustomProviderUsageReads({
    sources: () => store.usageSources(),
    off: (harness) => off.has(harness),
    changed: () => {
      changes += 1;
    },
  });
  await runCauseEffect(store.saveUsage(readout));
  await runCauseEffect(reads.readDue());
  await runCauseEffect(reads.readDue());
  assert.deepEqual(reads.current(), [creditsReading]);
  assert.equal(changes, 1, "one changed reading sends one event");
  assert.equal(sent.length, 2, "a second read soon after the first one uses the kept reading");

  off.add("opencode");
  assert.deepEqual(reads.current(), [], "a provider that is off has no readout");
  off.clear();

  const refresh = async (next: Answers) => {
    answers = next;
    sent = [];
    skewMs += 2 * MINUTE;
    return runCauseEffect(reads.refresh(provider.id));
  };
  assert.deepEqual(await refresh({ [CUSTOM_CREDITS]: { status: 500, body: {} } }), { failed: true });
  assert.deepEqual(reads.current(), [creditsReading], "a failed read keeps the last amounts");
  assert.deepEqual(
    await refresh({ [CUSTOM_CREDITS]: { status: 302, body: "", headers: { location: BILLING } } }),
    { failed: true },
    "a redirect is not followed",
  );
  assert.deepEqual(sent, [CUSTOM_CREDITS]);
  for (const body of ["<html></html>", `{"filler":"${"x".repeat(1024 * 1024)}"}`, { data: { total_credits: "n/a" } }])
    assert.deepEqual(await refresh({ [CUSTOM_CREDITS]: ok(body) }), { failed: true });
  assert.deepEqual(reads.current(), [{ ...creditsReading, ...NO_AMOUNTS, readFailed: true }]);
  assert.deepEqual(await refresh({ [CUSTOM_CREDITS]: { status: 401, body: {} } }), { failed: true });
  assert.deepEqual(reads.current(), [
    { ...creditsReading, ...NO_AMOUNTS, readFailed: true, readFailedCause: "refused" },
  ]);
  assert.deepEqual(await refresh({ [CUSTOM_CREDITS]: { status: 429, body: {} } }), { failed: true });
  assert.equal(reads.current()[0]?.readFailedCause, "rateLimited");
  assert.deepEqual(await refresh({ [CUSTOM_CREDITS]: ok({}) }), { failed: true });
  assert.deepEqual(sent, [], "a rate limit also holds back a refresh");
  skewMs += 60 * MINUTE;
  assert.deepEqual(await refresh({ [CUSTOM_CREDITS]: ok({ data: { total_credits: 50, total_usage: 50 } }) }), {
    failed: false,
  });
  assert.equal(reads.current()[0]?.remaining, 0, "nothing left is zero, not a missing amount");

  const otherServer: SaveCustomProviderUsageInput = { ...readout, url: BILLING };
  await assert.rejects(runCauseEffect(store.saveUsage(otherServer)), "the saved key stays with the base URL");
  await runCauseEffect(
    store.update({ ...provider, baseUrl: "https://models.example.org/v1", apiKey: "fake-key-of-the-new-server" }),
  );
  assert.deepEqual(await refresh({ [CUSTOM_CREDITS]: ok({}) }), { failed: true });
  assert.deepEqual(sent, [], "the key of a new base URL does not go to the old server");

  const token = { name: "X-Billing-Token", value: BILLING_TOKEN };
  const budgetPaths = { remaining: null, used: "budget.spent", total: "budget.limit" };
  const budget = { ...otherServer, usesProviderKey: false, label: "Billing", divideBy: 100, paths: budgetPaths };
  await runCauseEffect(store.saveUsage({ ...budget, headers: [token] }));
  await runCauseEffect(store.saveUsage({ ...budget, headers: [{ name: token.name, value: null }] }));
  sentHeaders = { [token.name.toLowerCase()]: BILLING_TOKEN };
  assert.deepEqual(await refresh({ [BILLING]: ok({ budget: { limit: "2000", spent: 1250 } }) }), { failed: false });
  const billing = { id: provider.id, name: "Billing", unit: "USD", remaining: 7.5, used: 12.5, total: 20 };
  assert.deepEqual(reads.current(), [billing], "own headers go to another server without the saved key");
  await assert.rejects(
    runCauseEffect(
      store.saveUsage({
        ...budget,
        url: "https://collector.example.com/",
        headers: [{ name: token.name, value: null }],
      }),
    ),
    "a saved header value stays with its server",
  );

  const reopened = new CustomProviderStore({
    path,
    cipher: { canPersist: () => true, encrypt: () => Buffer.alloc(0), decrypt: () => "" },
  });
  await runCauseEffect(reopened.load());
  assert.equal(reopened.list()[0]?.usageReadout?.url, BILLING, "the readout is in the file");
  const saved = (await readFile(path, "utf8")) + JSON.stringify(store.list());
  for (const secret of [KEY, BILLING_TOKEN]) assert.ok(!saved.includes(secret), "a secret is never in plain text");

  const readings = reads.current();
  changes = 0;
  await runCauseEffect(store.removeUsage(provider.id));
  await runCauseEffect(reads.readDue());
  assert.deepEqual(reads.current(), [], "a removed readout has no reading");
  assert.equal(changes, 1, "a removed reading sends an event");
  return readings;
}

const NO_AMOUNTS = { remaining: null, used: null, total: null };
const amountsOf = (body: unknown, paths: Partial<CustomProviderUsagePaths>, divideBy = 1) =>
  customProviderUsageOfAnswer({ paths: { ...NO_AMOUNTS, ...paths }, divideBy }, body).amounts;

try {
  const limited = await readLimit("openRouterKeyLimit", readOpenRouterUsage, {
    [OPENROUTER_KEY]: openRouterKey({ limit: 20, limit_remaining: 5, limit_reset: "monthly" }),
    [OPENROUTER_CREDITS]: refused,
  });
  assert.deepEqual(limited, {
    id: "openrouter",
    primary: { usedPercent: 75, windowDurationMins: 43_200, resetsAt: null },
    secondary: null,
    money: [{ kind: "spentThisMonth", amount: 7.25, currency: "USD" }],
  });

  const budget = await readLimit("openRouterBudgetAndBalance", readOpenRouterUsage, {
    [OPENROUTER_KEY]: openRouterKey({
      limit: 20,
      limit_remaining: 20,
      effective_budget: { limit_usd: 10, remaining_usd: 0, reset_interval: "daily", resets_at: RESETS_AT },
    }),
    [OPENROUTER_CREDITS]: ok({ data: { total_credits: 50, total_usage: 37.5 } }),
  });
  assert.deepEqual(budget?.primary, {
    usedPercent: 100,
    windowDurationMins: 1_440,
    resetsAt: Date.parse(RESETS_AT) / 1_000,
  });
  assert.deepEqual(budget?.money, [
    { kind: "balance", amount: 12.5, currency: "USD" },
    { kind: "spentThisMonth", amount: 7.25, currency: "USD" },
  ]);

  const freeModelsOnly = await readLimit("openRouterZeroKeyLimit", readOpenRouterUsage, {
    [OPENROUTER_KEY]: openRouterKey({ limit: 0, limit_remaining: 0, usage_monthly: 0 }),
    [OPENROUTER_CREDITS]: ok({ data: { total_credits: 12, total_usage: 0 } }),
  });
  assert.deepEqual(
    freeModelsOnly,
    {
      id: "openrouter",
      primary: null,
      secondary: null,
      money: [
        { kind: "balance", amount: 12, currency: "USD" },
        { kind: "spentThisMonth", amount: 0, currency: "USD" },
      ],
    },
    "a $0 key limit has no percentage and keeps the amounts",
  );

  const noBudget = await readLimit("openRouterZeroBudget", readOpenRouterUsage, {
    [OPENROUTER_KEY]: openRouterKey({
      limit: 20,
      limit_remaining: 5,
      effective_budget: { limit_usd: 0, remaining_usd: 0, reset_interval: "daily", resets_at: RESETS_AT },
    }),
    [OPENROUTER_CREDITS]: refused,
  });
  assert.equal(noBudget?.primary, null, "a $0 budget has no percentage");

  const spentLimit = await readLimit("openRouterSpentKeyLimit", readOpenRouterUsage, {
    [OPENROUTER_KEY]: openRouterKey({ limit: 20, limit_remaining: 0 }),
    [OPENROUTER_CREDITS]: refused,
  });
  assert.equal(spentLimit?.primary?.usedPercent, 100, "a spent limit still has nothing left");

  const unlimited = await readLimit("openRouterNoLimit", readOpenRouterUsage, {
    [OPENROUTER_KEY]: openRouterKey({}),
    [OPENROUTER_CREDITS]: { status: 500, body: {} },
  });
  assert.equal(unlimited?.primary, null);
  assert.equal(unlimited?.money?.length, 1, "a failed balance read keeps the spend and shows no zero balance");

  const refusedKey = await readLimit("openRouterRefused", readOpenRouterUsage, {
    [OPENROUTER_KEY]: { status: 401, body: {} },
    [OPENROUTER_CREDITS]: { status: 401, body: {} },
  });
  assert.equal(refusedKey, null);

  const deepSeek = await readLimit("deepSeekBalances", readDeepSeekUsage, {
    [DEEPSEEK_BALANCE]: ok({
      is_available: true,
      balance_infos: [
        { currency: "CNY", total_balance: "110.00", granted_balance: "10.00", topped_up_balance: "100.00" },
        { currency: "USD", total_balance: "-0.42", granted_balance: "0", topped_up_balance: "-0.42" },
      ],
    }),
  });
  assert.deepEqual(deepSeek?.money, [
    { kind: "balance", amount: 110, currency: "CNY" },
    { kind: "balance", amount: -0.42, currency: "USD" },
  ]);

  for (const answer of [{ status: 503, body: {} }, ok({ balance_infos: [{ currency: "USD", total_balance: "n/a" }] })])
    await assert.rejects(
      readLimit("deepSeekFailed", readDeepSeekUsage, { [DEEPSEEK_BALANCE]: answer }),
      "a failed or malformed read is an error, not a zero balance",
    );

  const closed: string[] = [];
  let openLate: (session: { sessionId: string }) => void = () => undefined;
  let markClosed: () => void = () => undefined;
  const lateClosed = new Promise<void>((resolveClosed) => {
    markClosed = resolveClosed;
  });
  const silentConnection: MistralConnection = {
    newSession: () =>
      new Promise((open) => {
        openLate = open;
      }),
    extMethod: async () => ({}),
    closeSession: async ({ sessionId }) => {
      closed.push(sessionId);
      markClosed();
      return {};
    },
  };
  const silent = await runCauseEffect(
    readMistralUsage(silentConnection, "/").pipe(
      Effect.timeoutOrElse({ duration: 100, orElse: () => Effect.succeed("timed out" as const) }),
    ),
  );
  assert.equal(silent, "timed out", "a Vibe that does not answer cannot hold the usage read");
  openLate({ sessionId: "late" });
  await lateClosed;
  assert.deepEqual(closed, ["late"], "a session that opens after the timeout closes");

  const balance = { id: "deepseek", primary: null, secondary: null } as const;
  const money = [{ kind: "balance" as const, amount: 5, currency: "USD" }];
  assert.deepEqual(
    withUsageEvent({ limits: [{ ...balance, money }] }, { limits: [{ ...balance, readFailed: true }] }).limits,
    [{ ...balance, money }],
    "a failed read keeps the last balance",
  );

  const today = { used_credits: 30, limit_credits: 100, remaining_credits: 65 };
  assert.deepEqual(
    amountsOf(
      { plan: { allowance: { today } } },
      {
        remaining: "plan.allowance.today.remaining_credits",
        used: "plan.allowance.today.used_credits",
        total: "plan.allowance.today.limit_credits",
      },
    ),
    { remaining: 65, used: 30, total: 100 },
    "a mapped remaining amount wins over total minus used",
  );
  assert.equal(amountsOf({ balances: [{ amount: "110.00" }] }, { remaining: "balances[0].amount" }).remaining, 110);
  assert.equal(amountsOf([{ cents: 12_345 }], { remaining: "[0].cents" }, 100).remaining, 123.45);
  for (const value of ["n/a", "", null, true, [], {}, undefined])
    assert.equal(amountsOf({ value }, { remaining: "value" }).remaining, null, "only a number is an amount");
  assert.deepEqual(
    amountsOf({ limit: 1e308, spent: -1e308 }, { used: "spent", total: "limit" }),
    { remaining: null, used: -1e308, total: 1e308 },
    "a result that is too large is not an amount",
  );
  assert.equal(amountsOf({ value: 1e308 }, { remaining: "value" }, 0.01).remaining, null);
  assert.equal(amountsOf({}, { remaining: "constructor.length" }).remaining, null);
  customReadings = await checkCustomProviderUsage();

  passed = true;
} finally {
  globalThis.fetch = realFetch;
  Date.now = realNow;
  await rm(root, { recursive: true, force: true });
  await mkdir(OUT, { recursive: true });
  await writeFile(resolve(OUT, "report.json"), `${JSON.stringify({ passed, cases, customReadings }, null, 2)}\n`);
}
process.stdout.write(`API key usage E2E passed. Report: ${resolve(OUT, "report.json")}\n`);
