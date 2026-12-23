import assert from "node:assert/strict";
import { mkdir, mkdtemp, readdir, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { LATEST_PROTOCOL_VERSION } from "@modelcontextprotocol/sdk/types.js";
import { runCauseEffect } from "../src/backend/effect-boundary";
import { startStdioMcpRelay } from "../src/backend/mcp-stdio-relay";

const OUT = resolve(import.meta.dirname, "../.openbot-build/mcp-stdio-relay-left-session-e2e");
const LEFT_SESSION_GRACE_MS = 300;

const SERVER = `
const { rmSync, writeFileSync } = require("node:fs");
const { join } = require("node:path");
const marker = join(process.argv[2], "running-" + process.pid);
writeFileSync(marker, "");
process.on("exit", () => rmSync(marker, { force: true }));
process.on("SIGTERM", () => process.exit(0));
let buffer = "";
const send = (message) => process.stdout.write(JSON.stringify(message) + "\\n");
process.stdin.setEncoding("utf8");
process.stdin.on("end", () => process.exit(0));
process.stdin.on("data", (chunk) => {
  buffer += chunk;
  for (let end = buffer.indexOf("\\n"); end >= 0; end = buffer.indexOf("\\n")) {
    const message = JSON.parse(buffer.slice(0, end));
    buffer = buffer.slice(end + 1);
    if (message.id === undefined || message.params?.name === "hold") continue;
    if (message.method === "initialize") send({ jsonrpc: "2.0", id: message.id, result: { protocolVersion: message.params.protocolVersion, capabilities: { tools: {} }, serverInfo: { name: "pid", version: "1" } } });
    else if (message.method === "tools/call") send({ jsonrpc: "2.0", id: message.id, result: { content: [{ type: "text", text: "pid " + process.pid }] } });
    else send({ jsonrpc: "2.0", id: message.id, result: {} });
  }
});
`;

const report: { passed: boolean; running: Partial<Record<string, number>>; failures: string[] } = {
  passed: false,
  running: {},
  failures: [],
};

const root = await mkdtemp(join(tmpdir(), "openbot-mcp-stdio-relay-left-session-e2e-"));
const program = join(root, "pid-server.cjs");
const markers = join(root, "running");
await mkdir(markers);
await writeFile(program, SERVER);

const runningPids = async () => (await readdir(markers)).map((name) => name.replace("running-", ""));

const waitFor = async (check: () => boolean | Promise<boolean>, label: string) => {
  const deadline = Date.now() + 20_000;
  while (!(await check())) {
    if (Date.now() > deadline) throw new Error(`Timed out waiting for ${label}`);
    await new Promise((done) => setTimeout(done, 20));
  }
};

const relay = await runCauseEffect(
  startStdioMcpRelay({
    command: process.execPath,
    args: [program, markers],
    env: Object.fromEntries(
      Object.entries(process.env).filter((entry): entry is [string, string] => entry[1] !== undefined),
    ),
    cwd: root,
    leftSessionGraceMs: LEFT_SESSION_GRACE_MS,
  }),
);

const request = (method: "GET" | "POST", session: string | null, body?: unknown, signal?: AbortSignal) =>
  fetch(relay.url, {
    method,
    headers: {
      authorization: `Bearer ${relay.token}`,
      accept: method === "GET" ? "text/event-stream" : "application/json, text/event-stream",
      "content-type": "application/json",
      ...(session ? { "mcp-session-id": session, "mcp-protocol-version": LATEST_PROTOCOL_VERSION } : {}),
    },
    ...(body ? { body: JSON.stringify(body) } : {}),
    ...(signal ? { signal } : {}),
  });

interface Client {
  leave(): void;
  leaveDuringToolCall(): Promise<void>;
  pid(): Promise<string>;
}

async function connect(): Promise<Client> {
  const started = await request("POST", null, {
    jsonrpc: "2.0",
    id: 1,
    method: "initialize",
    params: {
      protocolVersion: LATEST_PROTOCOL_VERSION,
      capabilities: {},
      clientInfo: { name: "provider", version: "1" },
    },
  });
  const session = started.headers.get("mcp-session-id");
  assert(session, "the relay gives a session");
  await started.text();
  await request("POST", session, { jsonrpc: "2.0", method: "notifications/initialized" });
  const stream = new AbortController();
  const events = await request("GET", session, undefined, stream.signal);
  assert.equal(events.status, 200, "the client opens its event stream");
  const pid = async () => {
    const answer = await request("POST", session, {
      jsonrpc: "2.0",
      id: 2,
      method: "tools/call",
      params: { name: "pid", arguments: {} },
    });
    const found = /pid (\d+)/u.exec(await answer.text())?.[1];
    assert(found, `the client gets a tool answer (${answer.status})`);
    return found;
  };
  return {
    leave: () => stream.abort(),
    leaveDuringToolCall: async () => {
      const call = new AbortController();
      const hold = { jsonrpc: "2.0", id: 3, method: "tools/call", params: { name: "hold", arguments: {} } };
      const held = await request("POST", session, hold, call.signal);
      assert.equal(held.status, 200, "the tool call stays open");
      stream.abort();
      await pid();
      call.abort();
    },
    pid,
  };
}

const relayPid = async () => /pid (\d+)/u.exec(JSON.stringify(await runCauseEffect(relay.callTool("pid", {}))))?.[1];

try {
  const connected = await connect();
  const connectedPid = await connected.pid();
  const left = [await connect(), await connect()];
  const leftDuringCall = await connect();
  const leftPids = await Promise.all([...left, leftDuringCall].map((client) => client.pid()));
  const newest = await connect();
  const newestPid = await newest.pid();
  report.running.connected = (await runningPids()).length;
  assert.equal(report.running.connected, 5, "each client has its own server");

  for (const client of left) client.leave();
  await leftDuringCall.leaveDuringToolCall();
  newest.leave();
  await waitFor(
    async () => !(await runningPids()).some((pid) => leftPids.includes(pid)),
    "the servers of the clients that left to stop",
  );
  report.running.afterLeave = (await runningPids()).length;
  assert.deepEqual(
    (await runningPids()).sort(),
    [connectedPid, newestPid].sort(),
    "the server of the connected client and the newest server stay",
  );
  assert.equal(await connected.pid(), connectedPid, "the connected client keeps its server");
  assert.equal(await relayPid(), newestPid, "OpenBot can still call the newest server");

  const next = await connect();
  const nextPid = await next.pid();
  await waitFor(async () => !(await runningPids()).includes(newestPid), "the replaced newest server to stop");
  assert.deepEqual(
    (await runningPids()).sort(),
    [connectedPid, nextPid].sort(),
    "a newer server replaces the one that its client left",
  );
  report.running.afterReplace = (await runningPids()).length;

  await runCauseEffect(relay.close());
  await waitFor(async () => (await runningPids()).length === 0, "all servers to stop with the relay");
  report.running.afterClose = 0;
  report.passed = true;
} catch (error) {
  report.failures.push(error instanceof Error ? (error.stack ?? error.message) : String(error));
  await runCauseEffect(relay.close());
} finally {
  await rm(root, { recursive: true, force: true });
  await mkdir(OUT, { recursive: true });
  await writeFile(join(OUT, "report.json"), `${JSON.stringify(report, null, 2)}\n`);
}

process.stdout.write(`${report.passed ? "PASS" : "FAIL"} Report: ${join(OUT, "report.json")}\n`);
if (!report.passed) {
  process.stderr.write(`${report.failures.join("\n")}\n`);
  process.exit(1);
}
process.exit(0);
