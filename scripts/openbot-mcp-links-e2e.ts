import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import type { McpServerConfig } from "@openbot/contracts/ipc";
import { decodeMcpManagementState, parseMcpManagementInput } from "@openbot/contracts/openbot-mcp";
import { Effect } from "effect";
import type { AgentBrowserHost } from "../src/backend/agent/turn-lifecycle";

const OUT = resolve(import.meta.dirname, "../.openbot-build/openbot-mcp-links-e2e");
const root = await mkdtemp(join(tmpdir(), "openbot-mcp-links-"));
process.env.HOME = join(root, "home");
process.env.CODEX_HOME = join(root, "home", ".codex");
await mkdir(process.env.CODEX_HOME, { recursive: true });

const { AgentService } = await import("../src/backend/agent-service");
const { AgentStore } = await import("../src/backend/agent-store");
const { runCauseEffect } = await import("../src/backend/effect-boundary");
const { MailboxStore } = await import("../src/backend/mailbox-store");
const { acpMcpServerName, codexMcpServerKey, grokMcpServerName } = await import("../src/backend/mcp-provider-shapes");
const { OpenBotDatabase } = await import("../src/backend/openbot-database");
const { manageOpenBotMcp } = await import("../src/main/mcp-management");
const { OpenBotMcpServer } = await import("../src/main/openbot-mcp-server");

const NAME = "Sam’s server";
const unused = () => Effect.die("unused");
const browser: AgentBrowserHost = {
  listTabs: () => [],
  toolCanUseTab: () => false,
  beginTakeover: unused,
  endTakeover: () => {},
  resolveUploadTarget: unused,
  handleDynamicTool: unused,
  userControlTabFor: () => null,
  awaitUserControlRelease: unused,
  onChanged: () => () => {},
  onControlChanged: () => () => {},
  onDocumentChanged: () => () => {},
  clearControls: () => {},
  endControl: () => {},
  close: () => Effect.void,
  clearAgentSession: () => Effect.void,
  shareTab: () => undefined,
  unshareThread: () => undefined,
  agentTab: () => null,
};
const checks: { name: string; passed: boolean; detail: unknown }[] = [];
const cleanups: (() => Promise<unknown>)[] = [];

function check(name: string, passed: boolean, detail: unknown = null) {
  checks.push({ name, passed, detail });
  process.stdout.write(`${passed ? "PASS" : "FAIL"} ${name}${passed ? "" : ` ${JSON.stringify(detail)}`}\n`);
}

async function startHost(hostId: string) {
  const userData = join(root, hostId);
  const database = new OpenBotDatabase(userData);
  const store = new AgentStore(userData, join(userData, "home"), database);
  await runCauseEffect(store.initialize());
  const mailbox = new MailboxStore(userData, store.sharedRoot, store.database);
  await runCauseEffect(mailbox.initialize());
  const agents = new AgentService({ store, mailbox, browser });
  const saving = { fails: false };
  const server = new OpenBotMcpServer(join(userData, "mcp"), {
    agents,
    mailbox,
    turnAnswer: () => null,
    hostId: () => hostId,
    linkRequest: () => Effect.succeed({ status: 200, body: "" }),
    listServers: () => agents.listMcpServers(),
    removeServer: (input) => agents.removeMcpServer(input),
    savePeer: (input) =>
      agents.saveMcpServer(saving.fails ? { config: { ...input.config, url: "not an address" } } : input),
  });
  cleanups.push(async () => {
    await Effect.runPromise(server.stop());
    await runCauseEffect(agents.stop());
    database.close();
  });
  const manage = async (input: unknown) =>
    decodeMcpManagementState(await manageOpenBotMcp(server, parseMcpManagementInput(input)));
  return {
    hostId,
    saving,
    link: (peerHostId: string, peerName: string) =>
      manage({ action: "link", peerHostId, peerName }).then(
        () => "linked",
        (error: unknown) => String(error),
      ),
    unlink: (peerHostId: string) => manage({ action: "unlink", peerHostId }),
    links: async () => ((await manage({ action: "list" })).links ?? []).map((link) => link.hostId).sort(),
    accepts: (peerHostId: string) => Effect.runPromise(server.linkAllowed(peerHostId)),
    entries: (): McpServerConfig[] => agents.listMcpServers().filter((config) => config.url.includes("/link/")),
    entry: (peerHostId: string) =>
      agents.listMcpServers().find((config) => config.url.endsWith(`/link/${peerHostId}/mcp`))?.name,
    saveOwn: (config: McpServerConfig) => runCauseEffect(agents.saveMcpServer({ config })),
  };
}

try {
  const a = await startHost("host-a");
  const b = await startHost("host-b");
  const c = await startHost("host-c");

  const both = [await a.link(b.hostId, NAME), await b.link(a.hostId, NAME)];
  check(
    "The first link keeps the name of the server",
    both.every((result) => result === "linked") && a.entry("host-b") === NAME,
    both,
  );
  const second = [await a.link(c.hostId, NAME), await c.link(a.hostId, NAME)];
  check(
    "A second server with the same name links on both sides and gets a number",
    second.every((result) => result === "linked") &&
      a.entry("host-c") === `${NAME} 2` &&
      a.entry("host-b") === NAME &&
      c.entry("host-a") === NAME,
    { second, entries: a.entries().map((entry) => entry.name) },
  );
  await a.link(c.hostId, NAME);
  check("A repeated link does not add an entry", a.entries().length === 2, a.entries().length);

  await a.unlink(b.hostId);
  check(
    "Unlink removes only the selected server",
    (await a.links()).join() === "host-c" && a.entry("host-c") === `${NAME} 2` && !(await a.accepts("host-b")),
    await a.links(),
  );

  const long = "L".repeat(80);
  await a.link("host-long-1", long);
  await a.link("host-long-2", long);
  check(
    "A number fits in the name limit",
    a.entry("host-long-2") === `${"L".repeat(78)} 2`,
    a.entry("host-long-2") ?? null,
  );
  for (const [index, name] of ["张三的服务器", "李四的服务器", "王五服务器", "OpenBot", "openbot"].entries())
    await a.link(`host-name-${index}`, name);
  const entries = a.entries();
  const forms = {
    codex: entries.map((entry) => codexMcpServerKey(entry)),
    acp: entries.map((entry) => acpMcpServerName(entry)),
    grok: entries.map((entry) => acpMcpServerName(entry, [], grokMcpServerName)),
  };
  check(
    "Each linked server has its own name for each provider",
    entries.length === 8 && Object.values(forms).every((names) => new Set(names).size === names.length),
    forms,
  );

  a.saving.fails = true;
  const failed = await a.link("host-failed", "Another server");
  a.saving.fails = false;
  check(
    "A failed link leaves no link and no access",
    failed !== "linked" && !(await a.links()).includes("host-failed") && !(await a.accepts("host-failed")),
    { failed, accepts: await a.accepts("host-failed") },
  );
  check(
    "A failed link works on the next try",
    (await a.link("host-failed", "Another server")) === "linked" && (await a.accepts("host-failed")),
  );

  const own: McpServerConfig = {
    id: "",
    name: NAME,
    transport: "http",
    enabled: false,
    command: "",
    args: [],
    env: [],
    envPassthrough: [],
    workingDirectory: "",
    url: "https://example.com/mcp",
    headers: [],
  };
  await a.saveOwn(own);
  const typed = await a.saveOwn(own).then(
    () => "saved",
    (error: unknown) => String(error),
  );
  check("A name that a person types is still refused when it is in use", typed.includes("already exists"), typed);
} finally {
  for (const cleanup of cleanups) await cleanup();
  await rm(root, { recursive: true, force: true });
}

const passed = checks.length === 9 && checks.every((item) => item.passed);
await mkdir(OUT, { recursive: true });
await writeFile(join(OUT, "report.json"), `${JSON.stringify({ passed, checks }, null, 2)}\n`);
process.stdout.write(`${passed ? "PASS" : "FAIL"} ${join(OUT, "report.json")}\n`);
process.exit(passed ? 0 : 1);
