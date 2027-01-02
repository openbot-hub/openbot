import { readFileSync } from "node:fs";
import { writeFile } from "node:fs/promises";
import { createSecureServer, type Http2Session } from "node:http2";
import { join } from "node:path";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StreamableHTTPClientTransport } from "@modelcontextprotocol/sdk/client/streamableHttp.js";
import { isNumber } from "@openbot/contracts/runtime-values";
import { Effect } from "effect";
import { app } from "electron";
import { GitHubMcpProxy } from "../src/main/github-mcp-proxy";
import { ownConnectionFetch, sessionFetch } from "../src/main/session-fetch";
import { asTransport } from "./mcp-e2e-support";

const root = process.env.OPENBOT_E2E_ROOT;
if (!root) throw new Error("OPENBOT_E2E_ROOT is missing.");
app.commandLine.appendSwitch("ignore-certificate-errors");

const checks: { name: string; passed: boolean }[] = [];
const check = (name: string, passed: boolean) => checks.push({ name, passed });
const runs = new Map<string, number>();
const sessionsOf = new Map<string, Http2Session | undefined>();

function toolServer() {
  const server = createSecureServer({
    key: readFileSync(join(root ?? "", "key.pem")),
    cert: readFileSync(join(root ?? "", "cert.pem")),
  });
  server.on("sessionError", () => undefined);
  server.on("request", (request, response) => {
    request.on("error", () => undefined);
    response.on("error", () => undefined);
    let text = "";
    request.on("data", (chunk) => {
      text += chunk;
    });
    request.on("end", () => {
      if (request.method !== "POST") return response.writeHead(405).end();
      const message = JSON.parse(text);
      if (message.id === undefined) return response.writeHead(202).end();
      const reply = (result: unknown) => {
        response.writeHead(200, { "content-type": "application/json" });
        response.end(JSON.stringify({ jsonrpc: "2.0", id: message.id, result }));
      };
      if (message.method === "initialize")
        return reply({
          protocolVersion: message.params.protocolVersion,
          capabilities: { tools: {} },
          serverInfo: { name: "github", version: "1.0.0" },
        });
      if (message.method === "tools/list")
        return reply({
          tools: [
            { name: "get_me", inputSchema: { type: "object" }, annotations: { readOnlyHint: true } },
            { name: "push_files", inputSchema: { type: "object" }, annotations: { readOnlyHint: false } },
          ],
        });
      const { id, lose, waitMs } = message.params.arguments;
      const count = (runs.get(id) ?? 0) + 1;
      runs.set(id, count);
      sessionsOf.set(id, request.stream.session);
      if (lose && count === 1) return setTimeout(() => request.stream.session?.destroy(), 300);
      setTimeout(() => reply({ content: [{ type: "text", text: `done ${id}` }] }), isNumber(waitMs) ? waitMs : 0);
    });
  });
  return server;
}

async function verify(): Promise<void> {
  const server = toolServer();
  await new Promise<void>((done) => server.listen(0, "127.0.0.1", done));
  const address = server.address();
  if (!address || typeof address === "string") throw new Error("The tool server has no port.");
  let userToken = "ghu_e2e_1";
  const proxy = new GitHubMcpProxy({
    upstreamUrl: `https://${process.env.OPENBOT_E2E_HOST}:${address.port}/mcp`,
    fetch: (url, init) => sessionFetch(url, init),
    writeFetch: (url, init) => ownConnectionFetch(url, init),
    secret: () => "e2e",
    userToken: () => Effect.succeed(userToken),
    repositoryToken: () => null,
    canRead: () => Effect.succeed(true),
    refused: () => Effect.void,
  });
  await Effect.runPromise(proxy.start(null));
  const client = new Client({ name: "agent-e2e", version: "1.0.0" });
  await client.connect(
    asTransport(
      new StreamableHTTPClientTransport(new URL(proxy.url() ?? ""), {
        requestInit: { headers: { Authorization: "Bearer e2e" } },
      }),
    ),
  );
  await client.listTools();
  const call = async (name: string, id: string, options: { lose?: boolean; waitMs?: number; content?: string } = {}) =>
    JSON.stringify(await client.callTool({ name, arguments: { id, ...options } }));

  for (const id of ["first", "second"]) check(`the ${id} push works`, (await call("push_files", id)).includes("done"));
  check("two pushes use two connections", sessionsOf.get("first") !== sessionsOf.get("second"));
  const large = await call("push_files", "large", { content: "x".repeat(3_000_000) });
  check("a push of 3 MB works", large.includes("done large"));
  const lost = await call("push_files", "lost", { lose: true });
  check(`a push with a lost answer runs once (${runs.get("lost")})`, runs.get("lost") === 1);
  check(`a push with a lost answer says that it can be done already (${lost})`, lost.includes("may have completed"));
  const together = await Promise.all([
    call("push_files", "a", { lose: true }),
    call("push_files", "b", { waitMs: 800 }),
    call("push_files", "c", { waitMs: 800 }),
  ]);
  check(
    "a lost push does not stop the other pushes",
    together.slice(1).every((answer) => answer.includes("done")),
  );
  check(
    "pushes at the same time each run once",
    ["a", "b", "c"].every((id) => runs.get(id) === 1),
  );
  for (const id of ["read 1", "read 2"]) await call("get_me", id);
  check("reads share one connection", sessionsOf.get("read 1") === sessionsOf.get("read 2"));
  check(
    "a read with a lost answer still gets its answer",
    (await call("get_me", "r", { lose: true })).includes("done"),
  );
  userToken = "ghu_e2e_2";
  check(
    "a read after a token renewal with a lost answer still gets its answer",
    (await call("get_me", "renewed", { lose: true })).includes("done"),
  );
  await client.close();
  await Effect.runPromise(proxy.stop());
}

void app
  .whenReady()
  .then(verify)
  .then(
    () => undefined,
    (error: unknown) => (error instanceof Error ? (error.stack ?? error.message) : String(error)),
  )
  .then(async (error) => {
    const passed = !error && checks.every((item) => item.passed);
    await writeFile(join(root, "report.json"), JSON.stringify({ passed, checks, error }, null, 2));
    app.exit(passed ? 0 : 1);
  });
