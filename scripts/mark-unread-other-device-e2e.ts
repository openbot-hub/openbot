import assert from "node:assert/strict";
import { chmodSync, mkdirSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
import type { OpenBotDesktopApi } from "@openbot/contracts/ipc";
import { translateFor } from "@openbot/i18n";
import { createOpenBotLogger } from "@openbot/logging";
import type { Page } from "playwright-core";
import { assertMutationAllowed, connectToDevApp } from "./dev-automation/cdp-client";
import { readDevInstanceRecords } from "./dev-automation/instance-registry";

declare global {
  interface Window {
    openbot: OpenBotDesktopApi;
  }
}

const NAME = "mark-unread-other-device-e2e";
const OUT = resolve(import.meta.dirname, "../.openbot-build", NAME);
const PI_PATH = resolve(OUT, "bin", "pi");
const WAIT_MS = 60_000;
const SETTLE_ROUND_TRIPS = 20;
const t = translateFor("en");
const logger = createOpenBotLogger(NAME);

if (process.argv.includes("--setup")) {
  mkdirSync(resolve(OUT, "bin"), { recursive: true });
  mkdirSync(resolve(OUT, "pi"), { recursive: true });
  const fake = resolve(import.meta.dirname, "provider-fakes/agents/pi-empty-answer.ts");
  writeFileSync(PI_PATH, `#!/bin/sh\nexport FAKE_DIR="${resolve(OUT, "pi")}"\nexec bun "${fake}" "$@"\n`);
  chmodSync(PI_PATH, 0o755);
  logger.info(
    `Start the stack with: OPENBOT_PI_PATH=${PI_PATH} OPENBOT_DEV_CLIENT_TRANSPORT=webrtc bun run dev:test-client`,
  );
  process.exit(0);
}

const records = readDevInstanceRecords().filter((record) => resolve(record.projectRoot) === resolve(process.cwd()));
const hostRecord = records.find((record) => record.service === "app");
const clientRecord = records.find((record) => record.service === "test-client");
assert.ok(
  hostRecord && clientRecord,
  `Run \`bun scripts/${NAME}.ts --setup\`, then start the printed command in this worktree.`,
);
for (const record of [hostRecord, clientRecord])
  assertMutationAllowed({
    command: NAME,
    allowMutations: process.argv.includes("--allow-mutations"),
    instanceNamed: true,
    target: record.instanceId,
  });

const connect = (record: typeof hostRecord) =>
  connectToDevApp(record.remoteDebuggingPort, logger, {
    expectedRendererPort: record.rendererPort,
    ownerPid: record.pid,
  });
const hostSession = await connect(hostRecord);
const clientSession = await connect(clientRecord);
const host = hostSession.page;
const client = clientSession.page;

interface Check {
  name: string;
  passed: boolean;
  detail: unknown;
}
const checks: Check[] = [];
const report = { checks, passed: false };

async function waitUntil<T>(label: string, read: () => Promise<T>, ready: (value: T) => boolean): Promise<T> {
  const deadline = Date.now() + WAIT_MS;
  for (;;) {
    const value = await read();
    if (ready(value)) return value;
    if (Date.now() > deadline) throw new Error(`Timed out: ${label}. Last value: ${JSON.stringify(value)}`);
    await host.waitForTimeout(250);
  }
}

const unreadOnHost = (agentId: string) =>
  host.evaluate(async (id) => (await window.openbot.agent.listConversationReads())[id]?.unreadCount ?? 0, agentId);

async function unreadAfterRoundTrips(agentId: string): Promise<number[]> {
  const counts: number[] = [];
  for (let trip = 0; trip < SETTLE_ROUND_TRIPS; trip += 1) counts.push(await unreadOnHost(agentId));
  return counts;
}

async function unreadChats(page: Page): Promise<number> {
  const text = await page.getByRole("tab", { name: new RegExp(`^${t("sidebar.filter.unread")}`) }).textContent();
  return Number(text?.match(/(\d+) unread$/)?.[1] ?? 0);
}

async function latestReplyId(agentId: string): Promise<string | null> {
  const page = await host.evaluate(
    (id) => window.openbot.agent.readConversationPage({ agentId: id, anchor: { type: "latest" }, limit: 20 }),
    agentId,
  );
  return page.messages.findLast((message) => message.author === "assistant")?.id ?? null;
}

async function markReadOnHost(agentId: string): Promise<void> {
  const page = await host.evaluate(
    (id) => window.openbot.agent.readConversationPage({ agentId: id, anchor: { type: "latest" }, limit: 1 }),
    agentId,
  );
  await host.evaluate(
    ([id, through]) => window.openbot.agent.markConversationRead({ agentId: id, throughMessageId: through }),
    [agentId, page.messages.at(-1)?.id ?? null] as const,
  );
  await waitUntil(
    "the chat is read",
    () => unreadOnHost(agentId),
    (count) => count === 0,
  );
}

const openChat = (page: Page, name: string) =>
  page
    .getByRole("navigation", { name: t("sidebar.nav.label") })
    .getByRole("button", { name: new RegExp(`^${name}[,.]`) })
    .first()
    .click({ timeout: WAIT_MS });

async function createReplyingAgent(name: string): Promise<string> {
  const deadline = Date.now() + WAIT_MS;
  for (;;) {
    const existing = (await host.evaluate(() => window.openbot.agent.listAgents())).find(
      (agent) => agent.name === name,
    );
    if (existing) return existing.id;
    try {
      const created = await host.evaluate(
        (agentName) =>
          window.openbot.agent.createAgent({
            name: agentName,
            description: "Answers each message.",
            avatarSeed: agentName.toLowerCase().replaceAll(" ", "-"),
            avatarHue: null,
            initialMessage: "Hello",
            provider: "pi",
            model: "openrouter/fake/empty",
          }),
        name,
      );
      return created.id;
    } catch (error) {
      if (Date.now() > deadline) throw error;
      await host.waitForTimeout(1_000);
    }
  }
}

try {
  const serverId = await client.evaluate(async () => {
    const server = (await window.openbot.servers.list()).find((entry) => entry.kind === "remote");
    if (server && !server.active) await window.openbot.servers.select(server.id);
    return server?.id ?? null;
  });
  assert.ok(serverId, "The test client must be joined to the dev host.");

  const run = Date.now().toString(36);
  const watched = `Unread check ${run}`;
  const other = `Unread other ${run}`;
  const agentId = await createReplyingAgent(watched);
  await createReplyingAgent(other);
  const firstReply = await waitUntil("the agent replies", () => latestReplyId(agentId), Boolean);
  assert.ok(firstReply);

  await markReadOnHost(agentId);
  await openChat(client, watched);
  await openChat(host, other);
  const clientUnreadBefore = await unreadChats(client);
  await host.evaluate(
    ([id, from]) => window.openbot.agent.markConversationUnread({ agentId: id, fromMessageId: from }),
    [agentId, firstReply] as const,
  );
  await waitUntil(
    "the joined desktop shows the chat unread",
    () => unreadChats(client),
    (count) => count > clientUnreadBefore,
  );
  const afterPageCopy = await unreadAfterRoundTrips(agentId);
  checks.push({
    name: "a mark made on the host stays while the joined desktop shows the chat",
    passed: afterPageCopy.every((count) => count > 0),
    detail: afterPageCopy,
  });

  await markReadOnHost(agentId);
  await openChat(client, other);
  await openChat(host, watched);
  await host.evaluate(() => window.dispatchEvent(new Event("blur")));
  const hostUnreadBefore = await unreadChats(host);
  await client.evaluate(
    ([id, from, server]) => window.openbot.agent.markConversationUnread({ agentId: id, fromMessageId: from }, server),
    [agentId, firstReply, serverId] as const,
  );
  await waitUntil(
    "the host shows the chat unread",
    () => unreadChats(host),
    (count) => count > hostUnreadBefore,
  );
  await host.evaluate(() => window.dispatchEvent(new Event("focus")));
  const afterFocus = await unreadAfterRoundTrips(agentId);
  checks.push({
    name: "a mark made on the joined desktop stays when the host window gets the focus",
    passed: afterFocus.every((count) => count > 0),
    detail: afterFocus,
  });

  await host.evaluate(() => window.dispatchEvent(new Event("blur")));
  await client.evaluate(
    ([id, server]) =>
      window.openbot.agent.sendMessage(
        { agentId: id, text: "Hello again", clientMessageId: crypto.randomUUID() },
        server,
      ),
    [agentId, serverId] as const,
  );
  await waitUntil(
    "the agent replies again",
    () => latestReplyId(agentId),
    (id) => id !== null && id !== firstReply,
  );
  await waitUntil(
    "the reply is unread on the host",
    () => unreadOnHost(agentId),
    (count) => count > 0,
  );
  await waitUntil(
    "the host shows the new reply",
    () =>
      host
        .getByRole("main", { name: t("conversation.view.label") })
        .getByRole("article")
        .filter({ hasText: "Done." })
        .count(),
    (count) => count >= 2,
  );
  await host.evaluate(() => window.dispatchEvent(new Event("focus")));
  const afterReplyAway = await waitUntil(
    "a reply that came while the host was away is read on focus",
    () => unreadOnHost(agentId),
    (count) => count === 0,
  );
  checks.push({
    name: "a reply that came while the host window was away is read when it gets the focus",
    passed: afterReplyAway === 0,
    detail: afterReplyAway,
  });

  mkdirSync(OUT, { recursive: true });
  await host.screenshot({ path: resolve(OUT, "host.png") });
  await client.screenshot({ path: resolve(OUT, "client.png") });
  report.passed = checks.every((check) => check.passed);
} finally {
  mkdirSync(OUT, { recursive: true });
  writeFileSync(resolve(OUT, "report.json"), `${JSON.stringify(report, null, 2)}\n`);
  await hostSession.close();
  await clientSession.close();
}
assert.ok(report.passed, `Checks failed. See ${resolve(OUT, "report.json")}.`);
logger.info(`Passed ${checks.length} checks. Wrote ${resolve(OUT, "report.json")}.`);
