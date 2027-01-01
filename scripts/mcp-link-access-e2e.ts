import assert from "node:assert/strict";
import { access, mkdir, mkdtemp, readdir, readFile, rm, writeFile } from "node:fs/promises";
import { join, resolve } from "node:path";
import type { McpServerConfig } from "@openbot/contracts/ipc";
import { decodeMcpManagementState, mcpLinkNames, supportedMcpLinkTools } from "@openbot/contracts/openbot-mcp";
import { Effect } from "effect";
import { leadsToOpenBotServer } from "../src/backend/mcp-provider-shapes";
import { manageOpenBotMcp } from "../src/main/mcp-management";
import { OpenBotMcpServer } from "../src/main/openbot-mcp-server";
import type { McpLinkCheck } from "../src/main/openbot-mcp-tools";
import { mcpServerConfig } from "./mcp-e2e-support";
import { refusingMcpHost } from "./mcp-link-e2e-support";

async function checkLinkAccess(root: string) {
  const link = { action: "link", peerHostId: "peer", peerName: "Peer" } as const;
  const servers: McpServerConfig[] = [];
  let checks = 0;
  let appsChecks = 0;
  let issue: McpLinkCheck = "ineligible";
  const start = () =>
    new OpenBotMcpServer(root, {
      ...refusingMcpHost,
      agents: {
        ...refusingMcpHost.agents,
        endWithdrawnApps: () =>
          Effect.sync(() => {
            appsChecks++;
          }),
      },
      hostId: () => "own",
      checkLink: (own, peer) =>
        Effect.sync(() => {
          checks++;
          assert.equal(own, "own");
          assert.equal(peer, "peer");
          return issue;
        }),
      linkRequest: () => Effect.die("A link check must not contact the peer"),
      listServers: () => servers,
      savePeer: ({ config }) =>
        Effect.sync(() => {
          servers.push({ ...config, id: "saved" });
          return servers;
        }),
      removeServer: ({ mcpServerId }) =>
        Effect.sync(() => {
          assert.equal(mcpServerId, "saved");
          servers.pop();
          return servers;
        }),
    });
  let server = start();
  try {
    await assert.rejects(manageOpenBotMcp(server, link), /same owner account/);
    issue = "unverified";
    await assert.rejects(manageOpenBotMcp(server, link), /Try again later/);
    issue = "registration-refused";
    await assert.rejects(manageOpenBotMcp(server, link), /Publish it to your account first/);
    await assert.rejects(access(root), { code: "ENOENT" });
    assert.equal(servers.length, 0);
    issue = null;
    const saved = await manageOpenBotMcp(server, link);
    assert.deepEqual(saved.links, [{ hostId: "peer", name: "Peer", tools: [] }]);
    const { linkTools, ...olderHost } = decodeMcpManagementState(saved);
    assert.deepEqual(linkTools, ["channels", "channelEdit", "channelPost", "agents", "apps"]);
    assert.deepEqual(supportedMcpLinkTools(saved), linkTools);
    assert.deepEqual(supportedMcpLinkTools(decodeMcpManagementState(olderHost)), []);
    const allow = { action: "linkTool", peerHostId: "peer", tool: "channels", on: true } as const;
    assert.deepEqual((await manageOpenBotMcp(server, allow)).links?.[0]?.tools, ["channels"]);
    assert.deepEqual((await manageOpenBotMcp(server, { ...allow, tool: "agents" })).links?.[0]?.tools, [
      "channels",
      "agents",
    ]);
    assert.deepEqual((await manageOpenBotMcp(server, { ...allow, on: false })).links?.[0]?.tools, ["agents"]);
    assert.deepEqual((await manageOpenBotMcp(server, { ...allow, tool: "apps" })).links?.[0]?.tools, [
      "agents",
      "apps",
    ]);
    const checksBefore = appsChecks;
    await manageOpenBotMcp(server, { ...allow, tool: "apps", on: false });
    assert.equal(appsChecks, checksBefore + 1);
    await manageOpenBotMcp(server, { action: "list" });
    assert.equal(appsChecks, checksBefore + 1);
    const [toolsFile] = await readdir(join(root, "link-tools"));
    assert.ok(toolsFile);
    const toolsPath = join(root, "link-tools", toolsFile);
    await writeFile(toolsPath, JSON.stringify({ peerHostId: "peer", tools: ["agents", "later"] }));
    assert.deepEqual((await manageOpenBotMcp(server, allow)).links?.[0]?.tools, ["agents", "channels"]);
    assert.ok((await readFile(toolsPath, "utf8")).includes("later"));
    for (const damaged of ["", "{", JSON.stringify({ peerHostId: "someone-else", tools: ["agents"] })]) {
      await writeFile(toolsPath, damaged);
      assert.deepEqual((await manageOpenBotMcp(server, { action: "list" })).links?.[0]?.tools, []);
    }
    await assert.rejects(manageOpenBotMcp(server, { ...allow, peerHostId: "unknown" }));
    await manageOpenBotMcp(server, allow);
    issue = "unverified";
    await assert.rejects(manageOpenBotMcp(server, link), /Try again later/);
    assert.deepEqual((await manageOpenBotMcp(server, { action: "list" })).links?.[0]?.tools, ["channels"]);
    issue = null;
    assert.deepEqual((await manageOpenBotMcp(server, link)).links, saved.links);
    const newerHost = { ...saved, later: true, links: [{ hostId: "peer", name: "Peer", tools: [], later: true }] };
    assert.deepEqual(decodeMcpManagementState(newerHost), decodeMcpManagementState(saved));
    assert.deepEqual(saved.linkIssues, []);
    assert.equal(servers.length, 1);
    assert.equal(await Effect.runPromise(server.linkAllowed("peer")), true);
    issue = "ineligible";
    await assert.rejects(manageOpenBotMcp(server, link), /same owner account/);
    assert.deepEqual((await manageOpenBotMcp(server, { action: "list" })).linkIssues, [
      { hostId: "peer", reason: "ineligible" },
    ]);
    await Effect.runPromise(server.stop());
    server = start();
    issue = "ineligible";
    const list = { action: "list" } as const;
    assert.equal((await manageOpenBotMcp(server, list, false)).linkIssues, undefined);
    const flagged = decodeMcpManagementState(await manageOpenBotMcp(server, list));
    assert.deepEqual(flagged.linkIssues, [{ hostId: "peer", reason: "ineligible" }]);
    assert.deepEqual(flagged.links, saved.links);
    await Effect.runPromise(server.stop());
    server = start();
    issue = "unverified";
    const unavailable = await manageOpenBotMcp(server, list);
    assert.deepEqual(unavailable.linkIssues, [{ hostId: "peer", reason: "unverified" }]);
    assert.equal(unavailable.registrationRefused, undefined);
    issue = "registration-refused";
    assert.equal((await manageOpenBotMcp(server, list, false)).registrationRefused, undefined);
    const refused = await manageOpenBotMcp(server, list);
    assert.deepEqual(refused.linkIssues, [{ hostId: "peer", reason: "unverified" }]);
    assert.equal(decodeMcpManagementState(refused).registrationRefused, true);
    issue = null;
    const published = await manageOpenBotMcp(server, list);
    assert.deepEqual(published.linkIssues, []);
    assert.equal(published.registrationRefused, undefined);
    issue = "unverified";
    const before = checks;
    const appsBefore = appsChecks;
    const removed = await manageOpenBotMcp(server, { action: "unlink", peerHostId: "peer" });
    assert.equal(checks, before);
    assert.equal(appsChecks, appsBefore + 1);
    assert.deepEqual(removed.links, []);
    assert.equal(servers.length, 0);
    assert.equal(await Effect.runPromise(server.linkAllowed("peer")), false);
    assert.deepEqual(await readdir(join(root, "link-tools")), []);
  } finally {
    await Effect.runPromise(server.stop());
  }
}

function checkOpenBotConnections() {
  const leads = (config: Partial<McpServerConfig>) =>
    leadsToOpenBotServer(mcpServerConfig({ name: "office", ...config }));
  const toOpenBot: Partial<McpServerConfig>[] = [
    { url: "http://127.0.0.1:28418/link/11111111-a/mcp" },
    { url: "https://signal.example.com/v1/mcp/route-1" },
    { name: "peer-1a2b3c4d", url: "https://mcp.example.com/mcp" },
    { transport: "stdio", url: "", command: "node", args: ["/opt/openbot-mcp.mjs", "serve", "peer-a"] },
    { transport: "stdio", url: "", command: "ssh", args: ["office", "node /opt/openbot-mcp.mjs serve peer-a"] },
  ];
  for (const config of toOpenBot) assert.equal(leads(config), true);
  const others: Partial<McpServerConfig>[] = [
    { url: "https://jira.example.com/mcp" },
    { url: "https://example.com/link/mcp" },
    { url: "not an address" },
    { transport: "stdio", url: "", command: "npx", args: ["bitbucket-mcp"] },
  ];
  for (const config of others) assert.equal(leads(config), false);
}

function checkLinkNames() {
  const links = [
    { hostId: "11111111-a", name: "Old name" },
    { hostId: "22222222-a", name: "Office" },
    { hostId: "33333333-a", name: "Office" },
    { hostId: "33333333-b", name: "Office" },
  ];
  const names = mcpLinkNames(links, (hostId) => (hostId === "11111111-a" ? "New name" : undefined));
  assert.deepEqual(
    [...names.values()],
    ["New name", "Office (22222222)", "Office (33333333-a)", "Office (33333333-b)"],
  );
}

const out = resolve(import.meta.dirname, "../.openbot-build/mcp-link-access-e2e");
await mkdir(out, { recursive: true });
const dir = await mkdtemp(join(out, "run-"));
try {
  checkLinkNames();
  checkOpenBotConnections();
  await checkLinkAccess(join(dir, "mcp"));
  const result = {
    refusedBeforeWrite: true,
    sameOwnerLinked: true,
    existingLinkFlagged: true,
    outageReported: true,
    refusedRegistrationReported: true,
    unlinkWithoutCheck: true,
    linkToolsOffByDefault: true,
    oneSidedRelinkTurnsToolsOff: true,
    unknownFieldsIgnored: true,
    damagedLinkToolsOff: true,
    currentLinkNames: true,
    openBotConnectionsFound: true,
  };
  await writeFile(join(out, "report.json"), JSON.stringify(result, null, 2));
  process.stdout.write("MCP link access checks passed.\n");
} finally {
  await rm(dir, { recursive: true, force: true });
}
