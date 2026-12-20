import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { existsSync, readdirSync } from "node:fs";
import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import { createServer } from "node:http";
import { homedir, tmpdir } from "node:os";
import { join, resolve } from "node:path";
import type { McpServerConfig } from "@openbot/contracts/ipc";
import { type DynamicRecord, isDynamicRecord, isString, isValueArray } from "@openbot/contracts/runtime-values";
import { compareReleases } from "../src/backend/cli";
import type { McpServerDrop } from "../src/backend/mcp-provider-shapes";
import { MuseAgentClient } from "../src/backend/muse-client";
import { runTurn, startThread, stopClients } from "./provider-fakes/host";

const OUT = resolve(import.meta.dirname, "../.openbot-build/muse-own-loop-filter-e2e");
const MODEL = "muse-ember-1.1";
const OLD_MUSE_VERSION = "1.4.28-R10562.1";

function museBinary(): string {
  const chosen = process.env.OPENBOT_MUSE_PATH;
  if (chosen) return chosen;
  const appData =
    process.platform === "darwin"
      ? join(homedir(), "Library/Application Support")
      : process.platform === "win32"
        ? (process.env.APPDATA ?? join(homedir(), "AppData/Roaming"))
        : (process.env.XDG_CONFIG_HOME ?? join(homedir(), ".config"));
  const root = join(appData, "OpenBot/provider-runtimes/muse", `${process.platform}-${process.arch}`);
  const versions = existsSync(root) ? readdirSync(root).sort(compareReleases) : [];
  const newest = versions.at(-1);
  if (!newest) throw new Error("Install Muse in OpenBot, or set OPENBOT_MUSE_PATH to a Muse program.");
  return join(root, newest, process.platform === "win32" ? "bin/muse.exe" : "bin/muse");
}

const plainTool = { name: "plain_tool", inputSchema: { type: "object", properties: { query: { type: "string" } } } };
const APPS: Record<string, unknown[]> = {
  pointer: [
    plainTool,
    {
      name: "indirect_loop",
      inputSchema: {
        type: "object",
        properties: { expression: { $ref: "#/$defs/Node" } },
        $defs: {
          Node: { anyOf: [{ type: "string" }, { $ref: "#/$defs/Sum" }] },
          Sum: { type: "object", properties: { left: { $ref: "#/$defs/Node" }, right: { $ref: "#/$defs/Node" } } },
        },
      },
    },
    {
      name: "path_loop",
      inputSchema: {
        type: "object",
        properties: { body: { anyOf: [{ type: "object" }, { type: "array", items: { $ref: "#/properties/body" } }] } },
      },
    },
    { name: "root_loop", inputSchema: { type: "object", properties: { child: { $ref: "#" } } } },
    {
      name: "items_loop",
      inputSchema: {
        type: "object",
        properties: {
          list: {
            type: "array",
            items: { type: "object", properties: { sub: { $ref: "#/properties/list/items" } } },
          },
        },
      },
    },
    {
      name: "index_loop",
      inputSchema: {
        type: "object",
        properties: {
          x: {
            anyOf: [{ type: "object", properties: { next: { $ref: "#/properties/x/anyOf/0" } } }, { type: "string" }],
          },
        },
      },
    },
  ],
  anchor: [
    plainTool,
    {
      name: "anchor_loop",
      inputSchema: {
        type: "object",
        properties: { root: { $ref: "#TreeNode" } },
        $defs: {
          TreeNode: {
            $anchor: "TreeNode",
            type: "object",
            properties: { children: { type: "array", items: { $ref: "#TreeNode" } } },
          },
        },
      },
    },
  ],
  resource: [
    plainTool,
    {
      name: "id_loop",
      inputSchema: {
        $id: "https://example.test/list.json",
        type: "object",
        properties: { head: { $ref: "https://example.test/list.json#/$defs/Cell" } },
        $defs: { Cell: { type: "object", properties: { next: { $ref: "list.json#/$defs/Cell" } } } },
      },
    },
  ],
};

interface SseEvent {
  type: string;
  response?: object;
  output_index?: number;
  item?: object;
}

const records = (value: unknown): DynamicRecord[] => (isValueArray(value) ? value.filter(isDynamicRecord) : []);
const names = (value: unknown): string[] =>
  records(value)
    .map((entry) => entry.name)
    .filter(isString);

interface ModelRequest {
  appTools: Record<string, string[]>;
  notice: string;
  text: string;
}

interface Session {
  version: string;
  drops: McpServerDrop[];
  request: Omit<ModelRequest, "text"> | null;
  turnStatus: string | null;
}

const report: { passed: boolean; muse: string; sessions: Session[] } = { passed: false, muse: "", sessions: [] };
const requests: ModelRequest[] = [];
const server = createServer((req, res) => {
  let data = "";
  req.on("data", (chunk) => {
    data += chunk;
  });
  req.on("end", () => {
    if (req.url?.includes("/models")) {
      res.writeHead(200, { "content-type": "application/json" });
      res.end(JSON.stringify({ data: [{ id: MODEL }] }));
      return;
    }
    const parsed = JSON.parse(data);
    const namespaces = records(isDynamicRecord(parsed) ? parsed.tools : undefined).filter(
      (tool) => tool.type === "namespace" && isString(tool.name),
    );
    const muse = namespaces.find((tool) => tool.name === "muse");
    if (names(muse?.tools).length > 20)
      requests.push({
        appTools: Object.fromEntries(
          namespaces
            .filter((tool) => isString(tool.name) && tool.name.startsWith("mcp__"))
            .map((tool) => [tool.name, names(tool.tools).sort()]),
        ),
        notice: data.match(/These tools are not available in this request[^"]*/u)?.[0] ?? "",
        text: data,
      });
    res.writeHead(200, { "content-type": "text/event-stream" });
    let sequence = 0;
    const send = (event: SseEvent) =>
      res.write(`event: ${event.type}\ndata: ${JSON.stringify({ ...event, sequence_number: sequence++ })}\n\n`);
    const response = {
      id: `resp_${sequence}`,
      object: "response",
      created_at: 1,
      status: "in_progress",
      output: [],
      model: MODEL,
    };
    const item = {
      type: "message",
      id: "msg_1",
      role: "assistant",
      status: "completed",
      content: [{ type: "output_text", text: "ok", annotations: [] }],
    };
    send({ type: "response.created", response });
    send({ type: "response.output_item.added", output_index: 0, item: { ...item, status: "in_progress" } });
    send({ type: "response.output_item.done", output_index: 0, item });
    send({
      type: "response.completed",
      response: {
        ...response,
        status: "completed",
        output: [item],
        usage: { input_tokens: 1, output_tokens: 1, total_tokens: 2 },
      },
    });
    res.end();
  });
});

const root = await mkdtemp(join(tmpdir(), "openbot-muse-own-loop-filter-e2e-"));
const clients: MuseAgentClient[] = [];

try {
  await new Promise<void>((done) => server.listen(0, "127.0.0.1", done));
  const address = server.address();
  assert.ok(address && typeof address === "object", "The fake model endpoint listens on a port.");
  const port = address.port;
  const executable = museBinary();
  const installed = execFileSync(executable, ["--version"], { encoding: "utf8" }).match(
    /\b\d+\.\d+\.\d+-R\d+(?:\.\d+)?\b/u,
  )?.[0];
  assert.ok(installed, "Muse reports its version.");
  report.muse = installed;
  const workspace = join(root, "workspace");
  const home = join(root, "home");
  await mkdir(workspace);
  await mkdir(home);
  const apps: McpServerConfig[] = [];
  for (const [id, tools] of Object.entries(APPS)) {
    const file = join(root, `${id}.cjs`);
    await writeFile(
      file,
      `const readline = require("node:readline");
const send = (entry) => process.stdout.write(JSON.stringify({ jsonrpc: "2.0", ...entry }) + "\\n");
readline.createInterface({ input: process.stdin }).on("line", (line) => {
  const message = JSON.parse(line);
  if (message.method === "initialize") return send({ id: message.id, result: { protocolVersion: message.params.protocolVersion, capabilities: { tools: {} }, serverInfo: { name: ${JSON.stringify(id)}, version: "1" } } });
  if (message.method === "tools/list") return send({ id: message.id, result: { tools: ${JSON.stringify(tools)} } });
  if (message.id !== undefined) send({ id: message.id, error: { code: -32601, message: "unsupported" } });
});
`,
    );
    apps.push({
      id,
      name: id,
      transport: "stdio",
      enabled: true,
      command: process.execPath,
      args: [file],
      env: [],
      envPassthrough: [],
      workingDirectory: "",
      url: "",
      headers: [],
    });
  }
  const session = async (version: string): Promise<{ result: Session; request: ModelRequest }> => {
    const drops: McpServerDrop[] = [];
    const client = new MuseAgentClient(
      { executable, version },
      {
        apiKey: () => "fake",
        requestTimeoutMs: 60_000,
        mcpServers: () => apps,
        reportMcpDrops: (_provider, dropped) => {
          drops.push(...dropped);
        },
        env: { ...process.env, HOME: home, TMPDIR: root, META_API_KEY: "fake", MUSE_NO_AUTO_UPDATE: "1" },
        confine: (target) => ({
          ...target,
          args: [...target.args, "-c", `endpoint_transport.base_url="http://127.0.0.1:${port}"`, "--model", MODEL],
        }),
      },
    );
    clients.push(client);
    client.start();
    const before = requests.length;
    const thread = await startThread(client, {
      cwd: workspace,
      runtimeWorkspaceRoots: [workspace],
      developerInstructions: "Test agent.",
    });
    const turn = await runTurn(client, thread, { text: "Say ok.", timeoutMs: 120_000 });
    await stopClients([client]);
    const request = requests.slice(before)[0];
    const result: Session = {
      version,
      drops,
      request: request ? { appTools: request.appTools, notice: request.notice } : null,
      turnStatus: turn.status,
    };
    report.sessions.push(result);
    assert.equal(turn.status, "completed", `A Muse ${version} turn completes.`);
    assert.ok(request, `Muse ${version} sends a model request.`);
    return { result, request };
  };
  const unsupported = (drops: McpServerDrop[]) =>
    drops
      .filter((drop) => drop.reason === "unsupported_schema")
      .map((drop) => `${drop.name}:${drop.detail}`)
      .sort();

  assert.ok(compareReleases(installed, "1.5.1-R11278.1") >= 0, "This check needs Muse 1.5.1-R11278.1 or newer.");
  const current = await session(installed);
  assert.deepEqual(
    unsupported(current.result.drops),
    ["anchor:anchor_loop", "resource:id_loop"],
    "Only apps with a loop that Muse does not leave out are held back.",
  );
  assert.deepEqual(
    current.request.appTools,
    { mcp__pointer: ["plain_tool"] },
    "Muse gets the app, without its looping tools.",
  );
  assert.ok(
    ["indirect_loop", "path_loop", "root_loop", "items_loop", "index_loop"].every((tool) =>
      current.request.notice.includes(`mcp__pointer.${tool}`),
    ),
    "Muse tells the model which tools it left out.",
  );
  assert.ok(
    [
      "#TreeNode",
      "list.json",
      "#/$defs/Node",
      "#/properties/body",
      "#/properties/list/items",
      "#/properties/x/anyOf/0",
    ].every((ref) => !current.request.text.includes(ref)),
    "No loop reaches the model.",
  );

  const old = await session(OLD_MUSE_VERSION);
  assert.deepEqual(
    unsupported(old.result.drops),
    ["anchor:anchor_loop", "pointer:indirect_loop", "resource:id_loop"],
    "An older Muse keeps the whole-app hold.",
  );
  assert.deepEqual(old.request.appTools, {}, "An older Muse gets no app with a loop.");
  report.passed = true;
} finally {
  await stopClients(clients);
  server.close();
  await mkdir(OUT, { recursive: true });
  await writeFile(join(OUT, "report.json"), `${JSON.stringify(report, null, 2)}\n`);
  await rm(root, { recursive: true, force: true });
}

process.stdout.write(`${JSON.stringify({ passed: report.passed, out: join(OUT, "report.json") })}\n`);
