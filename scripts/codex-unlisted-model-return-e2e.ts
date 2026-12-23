import assert from "node:assert/strict";
import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { AGENT_PROVIDERS, type AgentSummary } from "@openbot/contracts/ipc";
import {
  idleAgentBrowser,
  installFakeAgent,
  readJsonl,
  waitForProvider,
  writeProviderReport,
} from "./provider-fakes/host";

const OUT = resolve(import.meta.dirname, "../.openbot-build/codex-unlisted-model-return-e2e");
const root = await mkdtemp(join(tmpdir(), "openbot-codex-unlisted-"));
const home = join(root, "home");
const userData = join(root, "user-data");
const accountsRoot = join(root, "provider-accounts");
const catalogFile = join(root, "catalog.json");
const turnLog = join(root, "turns.jsonl");
const releaseFile = join(root, "release-held-turn");
const fakeCodex = join(root, "codex");
await mkdir(home, { recursive: true });
Object.assign(process.env, { HOME: home, CODEX_HOME: join(home, ".codex"), OPENBOT_CODEX_PATH: fakeCodex });
await installFakeAgent(fakeCodex, "codex-model-list", {
  FAKE_CATALOG: catalogFile,
  FAKE_LOG: turnLog,
  FAKE_ACCOUNTS: accountsRoot,
  FAKE_RELEASE: releaseFile,
});

const { AgentService } = await import("../src/backend/agent-service");
const { AgentStore } = await import("../src/backend/agent-store");
const { ProviderAccountStore } = await import("../src/backend/agent/provider-account-store");
const { runCauseEffect } = await import("../src/backend/effect-boundary");
const { MailboxStore } = await import("../src/backend/mailbox-store");
const { OpenBotDatabase } = await import("../src/backend/openbot-database");

const CHOSEN = "gpt-6.3-astra";
const REPLACEMENT = "gpt-6.2-astra";
const PICKED_BY_HAND = "gpt-6-luna";
const REREAD_AFTER_MS = 11 * 60_000;
const NEVER_MS = 24 * 60 * 60_000;

const listed = (model: string, efforts: string[]) => ({
  id: model,
  model,
  displayName: model,
  supportedReasoningEfforts: efforts.map((reasoningEffort) => ({ reasoningEffort, description: reasoningEffort })),
  defaultReasoningEffort: "medium",
  serviceTiers: [{ id: "priority", name: "Fast", description: "Fast" }],
});
const COMPLETE = [
  listed(CHOSEN, ["low", "medium", "high"]),
  listed(REPLACEMENT, ["low", "medium"]),
  listed(PICKED_BY_HAND, ["low", "medium"]),
];
const WITHOUT_CHOSEN = COMPLETE.slice(1);
const WITHOUT_BOTH = COMPLETE.slice(2);

type Seen = Pick<AgentSummary, "model" | "reasoningEffort"> & { fast: boolean; returnsTo: string | null };
type Observation = Record<string, Seen>;
const report: { passed: boolean; error?: string; steps: Record<string, Observation>; notes?: string[] } = {
  passed: false,
  steps: {},
};

const accounts = new ProviderAccountStore(join(userData, "openbot-provider-accounts-v1.json"), accountsRoot);
await runCauseEffect(accounts.load());
const second = await runCauseEffect(accounts.create("codex"));
assert.ok(second, "The second Codex account was created.");

async function openApp() {
  const database = new OpenBotDatabase(userData);
  const store = new AgentStore(userData, home, database);
  const service = new AgentService({
    store,
    mailbox: new MailboxStore(userData, store.sharedRoot, database),
    browser: idleAgentBrowser,
    providerAccounts: accounts,
    preferredProvider: "codex",
    offProviders: AGENT_PROVIDERS.filter((provider) => provider !== "codex"),
    providerIdleRelease: { afterMs: NEVER_MS, checkMs: 50, unassignedAfterMs: NEVER_MS },
  });
  await runCauseEffect(service.initialize());
  return {
    store,
    service,
    close: async () => {
      await runCauseEffect(service.stop());
      database.close();
    },
  };
}

await writeFile(catalogFile, JSON.stringify(COMPLETE));
let app = await openApp();
const ids: Record<string, string> = {};

function see(name: string): Seen {
  const agent = app.store.get(ids[name] ?? "");
  assert.ok(agent, `The agent "${name}" exists.`);
  return {
    model: agent.model,
    reasoningEffort: agent.reasoningEffort,
    fast: agent.fastMode === true,
    returnsTo: agent.usageLimitReturn?.model ?? null,
  };
}

const accountOf = (name: string) => app.store.get(ids[name] ?? "")?.providerAccountId;

function record(step: string): void {
  report.steps[step] = Object.fromEntries(Object.keys(ids).map((name) => [name, see(name)]));
}

let secondRemoved = false;
const accountListed = () =>
  secondRemoved ||
  app.service
    .getStatus()
    .providers?.find(({ id }) => id === "codex")
    ?.accounts?.some(({ id, state }) => id === second.id && state === "connected");

async function restartWith(catalog: typeof COMPLETE): Promise<void> {
  await app.close();
  await writeFile(catalogFile, JSON.stringify(catalog));
  app = await openApp();
  await waitForProvider("the second account to connect", accountListed);
}

const onModel = (label: string, model: string, names: string[]) =>
  waitForProvider(label, () => names.every((name) => see(name).model === model));

async function settled(name: string): Promise<void> {
  await waitForProvider(`the turns of "${name}" to end`, () =>
    app.service
      .listQueue(ids[name] ?? "")
      .deliveries.every(({ status }) => !["queued", "starting", "running"].includes(status)),
  );
}

async function modelOfNextTurn(name: string): Promise<string | undefined> {
  const before = (await readJsonl<{ model?: string }>(turnLog)).length;
  await runCauseEffect(app.service.sendMessage({ agentId: ids[name] ?? "", text: "Continue." }));
  await settled(name);
  const turns = (await readJsonl<{ model?: string }>(turnLog)).slice(before);
  assert.equal(turns.length, 1, `"${name}" ran one turn.`);
  return turns[0]?.model;
}

async function notesOf(name: string): Promise<string[]> {
  const { messages } = await runCauseEffect(app.service.readConversation(ids[name] ?? ""));
  return messages.filter(({ itemType }) => itemType === "model-switch:model-removed").map(({ text }) => text);
}

const chosen: Seen = { model: CHOSEN, reasoningEffort: "high", fast: true, returnsTo: null };

try {
  await waitForProvider("the second account to connect", accountListed);
  for (const [name, providerAccountId] of [
    ["first account", undefined],
    ["second account", second.id],
    ["idle on the removed account", second.id],
    ["busy on the removed account", second.id],
    ["picked during the removal", second.id],
    ["picked by hand", undefined],
  ] as const) {
    const agent = await runCauseEffect(
      app.service.createAgent({
        name,
        description: "Check the model after a gap in the model list.",
        provider: "codex",
        model: CHOSEN,
        reasoningEffort: "high",
        avatarSeed: name.replaceAll(" ", "-"),
        avatarHue: null,
        initialMessage: "Hello.",
        ...(providerAccountId ? { providerAccountId } : {}),
      }),
    );
    ids[name] = agent.id;
    await runCauseEffect(app.service.updateAgent({ agentId: agent.id, fastMode: true }));
    if (name === "second account") {
      const onFirstAccount = { automatic: true, order: [{ provider: "codex" as const, model: PICKED_BY_HAND }] };
      await runCauseEffect(app.service.updateAgent({ agentId: agent.id, backupModels: onFirstAccount }));
    }
    await settled(name);
    assert.deepEqual(see(name), chosen);
  }
  const withBackups = "with backups";
  const { id: backedUpId } = await runCauseEffect(
    app.service.createAgent({
      name: withBackups,
      description: "Check that a replacement of the same family stays.",
      provider: "codex",
      model: CHOSEN,
      reasoningEffort: "high",
      avatarSeed: "with-backups",
      avatarHue: null,
      initialMessage: "Hello.",
    }),
  );
  const order = [PICKED_BY_HAND, REPLACEMENT].map((model) => ({ provider: "codex" as const, model }));
  const backupModels = { automatic: true, order };
  const backedUp = await runCauseEffect(app.service.updateAgent({ agentId: backedUpId, backupModels }));
  assert.equal(backedUp.backupModels?.order.length, 2, "The agent has two backup models.");
  ids[withBackups] = backedUpId;
  await settled(withBackups);
  const names = Object.keys(ids);

  await restartWith(WITHOUT_CHOSEN);
  await onModel("each agent to move to the replacement", REPLACEMENT, names);
  record("a list without the model");
  for (const name of names) assert.equal(see(name).returnsTo, CHOSEN, `"${name}" keeps the way back.`);

  await runCauseEffect(app.service.updateAgent({ agentId: ids["picked by hand"] ?? "", model: PICKED_BY_HAND }));
  assert.equal(see("picked by hand").returnsTo, null, "A choice by hand clears the way back.");

  await restartWith(WITHOUT_CHOSEN);
  assert.equal(await modelOfNextTurn("first account"), REPLACEMENT, "A turn runs while the model is gone.");
  assert.equal(await modelOfNextTurn("second account"), REPLACEMENT, "A turn runs while the model is gone.");
  const backedUpTurns = [await modelOfNextTurn(withBackups), await modelOfNextTurn(withBackups)];
  assert.deepEqual(backedUpTurns, [REPLACEMENT, REPLACEMENT], "The replacement stays before the backup models.");
  record("the model stays removed");
  assert.equal((await notesOf("first account")).length, 1, "A removed model gives one note.");

  await restartWith(COMPLETE);
  await onModel("the agents to go back", CHOSEN, ["first account", "second account"]);
  record("listed again at a start");
  assert.deepEqual(see("first account"), chosen);
  assert.deepEqual(see("second account"), chosen);
  assert.equal(see("picked by hand").model, PICKED_BY_HAND, "A choice by hand stays.");
  assert.equal(await modelOfNextTurn("first account"), CHOSEN);
  assert.equal(await modelOfNextTurn("second account"), CHOSEN);
  report.notes = await notesOf("first account");
  assert.equal(report.notes.length, 2, "The chat has one note for each direction.");
  assert.equal((await notesOf("second account")).length, 2, "The chat has one note for each direction.");

  await restartWith(WITHOUT_CHOSEN);
  await onModel("the agent to move again", REPLACEMENT, ["first account"]);
  await writeFile(catalogFile, JSON.stringify(COMPLETE));
  const now = Date.now;
  Date.now = () => now() + REREAD_AFTER_MS;
  await onModel("the idle agent to go back while Codex runs", CHOSEN, ["first account"]).finally(() => {
    Date.now = now;
  });
  record("listed again while Codex runs");
  assert.deepEqual(see("first account"), chosen);

  const onRemovedAccount = ["idle on the removed account", "busy on the removed account"];
  const returning = ["first account", "second account", withBackups, ...onRemovedAccount];
  const pickedLater = "picked during the removal";
  await restartWith(WITHOUT_CHOSEN);
  await onModel("the agents to move again", REPLACEMENT, returning);
  await restartWith(WITHOUT_BOTH);
  await onModel("the replacement to leave the list too", PICKED_BY_HAND, returning);
  record("the replacement is gone too");
  assert.equal(accountOf("second account"), undefined, "The backup model runs on the first account.");
  await restartWith(COMPLETE);
  await onModel("the agents to go back to their first model", CHOSEN, [...returning, pickedLater]);
  record("both models are listed again");
  assert.equal(accountOf("second account"), second.id, "The first model runs on its own account again.");
  assert.deepEqual(see("first account"), chosen);
  assert.deepEqual(see("second account"), chosen);

  await restartWith(WITHOUT_CHOSEN);
  await onModel("the agents to move again", REPLACEMENT, returning);
  await restartWith(WITHOUT_BOTH);
  await onModel("the replacement to leave the list too", PICKED_BY_HAND, [...returning, pickedLater]);
  await runCauseEffect(app.service.updateAgent({ agentId: ids["first account"] ?? "", reasoningEffort: "low" }));
  for (const name of ["busy on the removed account", pickedLater])
    await runCauseEffect(app.service.sendMessage({ agentId: ids[name] ?? "", text: "HOLD this turn." }));
  await waitForProvider(
    "the held turns to start",
    async () => (await readJsonl<{ held?: boolean }>(turnLog)).filter(({ held }) => held).length === 2,
  );
  await runCauseEffect(app.service.removeProviderAccount("codex", second.id));
  secondRemoved = true;
  assert.equal(accountOf("busy on the removed account"), second.id, "A running turn keeps its account.");
  await runCauseEffect(app.service.updateAgent({ agentId: ids[pickedLater] ?? "", model: PICKED_BY_HAND }));
  await writeFile(releaseFile, "");
  await waitForProvider("the busy agent to leave the removed account", () =>
    [...onRemovedAccount, pickedLater].every((name) => accountOf(name) === undefined),
  );
  for (const name of onRemovedAccount) assert.equal(see(name).returnsTo, CHOSEN, `"${name}" keeps the way back.`);
  assert.equal(see(pickedLater).returnsTo, null, "A choice by hand during a turn clears the way back.");
  await restartWith(WITHOUT_CHOSEN);
  await onModel("the agents to go back to the replacement", REPLACEMENT, returning);
  record("only the replacement is listed again");
  assert.deepEqual(see("first account"), {
    model: REPLACEMENT,
    reasoningEffort: "low",
    fast: true,
    returnsTo: CHOSEN,
  });
  await restartWith(COMPLETE);
  await onModel("the agents to go back to their first model", CHOSEN, returning);
  record("the first model is listed again after the replacement");
  assert.deepEqual(see("first account"), { ...chosen, reasoningEffort: "low" });
  assert.deepEqual(see("second account"), chosen);
  for (const name of onRemovedAccount) assert.deepEqual(see(name), chosen);
  assert.equal(see(pickedLater).model, PICKED_BY_HAND, "A choice by hand during a turn stays.");
  report.passed = true;
} catch (error) {
  report.error = error instanceof Error ? (error.stack ?? error.message) : String(error);
} finally {
  await app.close().catch(() => undefined);
  process.stdout.write(await writeProviderReport(OUT, report));
  await rm(root, { recursive: true, force: true });
}
process.exit(report.passed ? 0 : 1);
