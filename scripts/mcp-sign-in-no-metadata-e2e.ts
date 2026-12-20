import { mkdir, writeFile } from "node:fs/promises";
import { createServer, type Server } from "node:http";
import { resolve } from "node:path";
import type { McpServerConfig } from "@openbot/contracts/ipc";
import { sourceText } from "@openbot/i18n/source";
import { Effect } from "effect";
import { runCauseEffect } from "../src/backend/effect-boundary";
import {
  McpOAuth,
  type McpOAuthRecord,
  mcpOAuthAccountKey,
  mcpOAuthRecordSchema,
} from "../src/backend/mcp-oauth-provider";
import { inspectMcpServer } from "../src/backend/mcp-probe";

const out = resolve(import.meta.dirname, "../.openbot-build/mcp-sign-in-no-metadata-e2e");
const REDIRECT_URL = "http://127.0.0.1:28417/mcp-auth";
const KEY_TEXT = sourceText("error.backend.mcpServerBearerKey");
const UNREADABLE_TEXT = sourceText("error.backend.mcpSignInMetadataUnreadable");

type Publishes = "nothing" | "resource-only" | "everything" | "default-addresses";

interface FakeServer {
  url: string;
  origin: string;
  publishes: Publishes;
  close: () => Promise<void>;
}

interface Case {
  name: string;
  test: { error: string | null; needs: string | null };
  signIn: { error: string | null };
  pagesOpened: string[];
  needsSignInBefore: boolean;
  needsSignInAfter: boolean;
  signedInAfter: boolean;
  savedFields: string[];
  failures: string[];
}

const report: { passed: boolean; cases: Case[]; failures: string[] } = { passed: false, cases: [], failures: [] };

async function fakeServer(): Promise<FakeServer> {
  const state: { publishes: Publishes } = { publishes: "nothing" };
  const server: Server = createServer((request, response) => {
    const origin = `http://127.0.0.1:${port()}`;
    const path = request.url?.split("?")[0] ?? "";
    const send = (status: number, value: unknown, headers: Record<string, string> = {}) => {
      response.writeHead(status, { "content-type": "application/json", ...headers });
      response.end(JSON.stringify(value));
    };
    const registers =
      (path === "/issuer/register" && state.publishes === "everything") ||
      (path === "/register" && state.publishes === "default-addresses");
    if (registers && request.method === "POST") {
      const chunks: Buffer[] = [];
      request.on("data", (chunk: Buffer) => chunks.push(chunk));
      request.on("end", () => {
        const asked: { redirect_uris?: string[] } = JSON.parse(Buffer.concat(chunks).toString("utf8"));
        send(201, { client_id: "registered-client", redirect_uris: asked.redirect_uris ?? [] });
      });
      return;
    }
    if (path === "/mcp") return send(401, { error: "unauthorized" }, { "www-authenticate": "Bearer" });
    if (
      path === "/.well-known/oauth-protected-resource/mcp" &&
      (state.publishes === "resource-only" || state.publishes === "everything")
    )
      return send(200, { resource: `${origin}/mcp`, authorization_servers: [`${origin}/issuer`] });
    if (path === "/.well-known/oauth-authorization-server/issuer" && state.publishes === "everything")
      return send(200, {
        issuer: `${origin}/issuer`,
        authorization_endpoint: `${origin}/issuer/authorize`,
        token_endpoint: `${origin}/issuer/token`,
        registration_endpoint: `${origin}/issuer/register`,
        response_types_supported: ["code"],
        code_challenge_methods_supported: ["S256"],
      });
    response.writeHead(404, { "content-type": "text/plain" });
    response.end("not found");
  });
  const port = () => {
    const address = server.address();
    if (!address || typeof address === "string") throw new Error("The fake server has no port.");
    return address.port;
  };
  await new Promise<void>((done) => server.listen(0, "127.0.0.1", done));
  const origin = `http://127.0.0.1:${port()}`;
  return {
    url: `${origin}/mcp`,
    origin,
    get publishes() {
      return state.publishes;
    },
    set publishes(value: Publishes) {
      state.publishes = value;
    },
    close: () => new Promise<void>((done) => server.close(() => done())),
  };
}

function httpConfig(url: string): McpServerConfig {
  return {
    id: "no-metadata",
    name: "no_metadata",
    transport: "http",
    enabled: true,
    command: "",
    args: [],
    env: [],
    envPassthrough: [],
    workingDirectory: "",
    url,
    headers: [],
  };
}

function oauthOn(records: Map<string, McpOAuthRecord>, pages: string[]): McpOAuth {
  const oauth: McpOAuth = new McpOAuth({
    storage: {
      read: (resource) => records.get(resource) ?? null,
      write: (resource, record) =>
        Effect.sync(() => void records.set(resource, mcpOAuthRecordSchema.parse(JSON.parse(JSON.stringify(record))))),
      clear: (resource) => Effect.sync(() => void records.delete(resource)),
    },
    openExternal: async (page) => {
      pages.push(page);
      const state = new URL(page).searchParams.get("state");
      if (state) setTimeout(() => oauth.cancelSignInPage(state), 50);
    },
    redirectUrl: REDIRECT_URL,
    signInTimeoutMs: 5_000,
  });
  return oauth;
}

async function runCase(
  name: string,
  server: FakeServer,
  records: Map<string, McpOAuthRecord>,
  seed: McpOAuthRecord | null,
): Promise<Case> {
  const key = mcpOAuthAccountKey(server.url) ?? server.url;
  if (seed) records.set(key, mcpOAuthRecordSchema.parse(seed));
  const pages: string[] = [];
  const oauth = oauthOn(records, pages);
  const config = httpConfig(server.url);
  const authority = {
    accessToken: (resource: string) => oauth.accessToken(resource),
    signIn: (resource: string) => oauth.signIn(resource),
  };
  const needsSignInBefore = oauth.needsSignIn(server.url);
  const test = await runCauseEffect(inspectMcpServer(config, 8_000, undefined, undefined, "here"));
  const signIn = await runCauseEffect(inspectMcpServer(config, 8_000, undefined, authority, "here"));
  return {
    name,
    test: { error: test.error, needs: test.needs },
    signIn: { error: signIn.error },
    pagesOpened: pages.map((page) => `${new URL(page).origin}${new URL(page).pathname}`),
    needsSignInBefore,
    needsSignInAfter: oauth.needsSignIn(server.url),
    signedInAfter: oauth.signedIn(server.url),
    savedFields: Object.keys(records.get(key) ?? {}).sort(),
    failures: [],
  };
}

function check(entry: Case, condition: boolean, text: string): void {
  if (!condition) entry.failures.push(text);
}

function checkRefusedAsKeyOnly(entry: Case, kept: string): void {
  check(entry, entry.test.needs === "key", `the test did not ask for a key: ${entry.test.needs}`);
  check(entry, entry.needsSignInBefore, "the saved sign-in did not need a sign-in before the attempt");
  check(entry, entry.signIn.error === KEY_TEXT, `the sign-in reported: ${entry.signIn.error}`);
  check(entry, entry.pagesOpened.length === 0, `a server with no OAuth metadata opened ${entry.pagesOpened.join()}`);
  check(entry, !entry.needsSignInAfter, "the server still needs a sign-in after it was found to take a key");
  check(entry, entry.savedFields.includes(kept), `the saved ${kept} was lost`);
  check(entry, entry.savedFields.includes("signInPageMissingAt"), "the missing sign-in page was not saved");
}

async function main(): Promise<void> {
  await mkdir(out, { recursive: true });
  const server = await fakeServer();
  try {
    const app = await runCase("saved-sign-in-app", server, new Map(), { app: { clientId: "user-entered-client" } });
    checkRefusedAsKeyOnly(app, "app");
    report.cases.push(app);

    const lostRecords = new Map<string, McpOAuthRecord>();
    const lost = await runCase("lost-sign-in-with-saved-client", server, lostRecords, {
      client: { client_id: "old-client", redirect_uris: [REDIRECT_URL], issuer: `${server.origin}/` },
      lostAt: Date.now(),
    });
    checkRefusedAsKeyOnly(lost, "lostAt");
    report.cases.push(lost);

    const renewal = await runCase("tokens-that-need-a-new-grant", server, new Map(), {
      client: { client_id: "old-client", redirect_uris: [REDIRECT_URL], issuer: `${server.origin}/` },
      tokens: { access_token: "old-access", token_type: "Bearer", refresh_token: "old-refresh" },
      obtainedAt: Date.now(),
      renewalFailedAt: Date.now(),
    });
    checkRefusedAsKeyOnly(renewal, "tokens");
    check(renewal, !renewal.signedInAfter, "a server that takes a key still shows as signed in");
    report.cases.push(renewal);

    server.publishes = "default-addresses";
    const legacy = await runCase("default-addresses-without-metadata", server, new Map(), null);
    check(legacy, legacy.pagesOpened.length === 1, `the sign-in opened ${legacy.pagesOpened.length} pages`);
    check(
      legacy,
      legacy.pagesOpened[0] === `${server.origin}/authorize`,
      `the sign-in opened ${legacy.pagesOpened[0]}`,
    );
    check(legacy, !legacy.savedFields.includes("signInPageMissingAt"), "a server that registered was saved as missing");
    report.cases.push(legacy);

    server.publishes = "resource-only";
    const advertised = await runCase("advertised-issuer-without-metadata", server, new Map(), {
      app: { clientId: "user-entered-client" },
    });
    check(advertised, advertised.signIn.error === UNREADABLE_TEXT, `the sign-in reported: ${advertised.signIn.error}`);
    check(advertised, advertised.pagesOpened.length === 0, "an issuer with no metadata opened a page");
    check(advertised, advertised.needsSignInAfter, "an advertised sign-in no longer needs a sign-in");
    check(
      advertised,
      !advertised.savedFields.includes("signInPageMissingAt"),
      "an advertised sign-in was saved as missing",
    );
    report.cases.push(advertised);

    server.publishes = "everything";
    const recovered = await runCase("metadata-published-later", server, lostRecords, null);
    check(recovered, recovered.pagesOpened.length === 1, `the sign-in opened ${recovered.pagesOpened.length} pages`);
    check(
      recovered,
      recovered.pagesOpened[0] === `${server.origin}/issuer/authorize`,
      `the sign-in opened ${recovered.pagesOpened[0]}`,
    );
    check(
      recovered,
      !recovered.savedFields.includes("signInPageMissingAt"),
      "the found metadata did not clear the mark",
    );
    check(recovered, recovered.savedFields.includes("lostAt"), "the saved lost sign-in was dropped");
    check(recovered, recovered.needsSignInAfter, "the lost sign-in no longer needs a sign-in");
    report.cases.push(recovered);
  } catch (error) {
    report.failures.push(error instanceof Error ? error.message : String(error));
  } finally {
    await server.close();
  }
  report.passed = report.failures.length === 0 && report.cases.every((entry) => entry.failures.length === 0);
  await writeFile(resolve(out, "report.json"), `${JSON.stringify(report, null, 2)}\n`);
  process.stdout.write(`${JSON.stringify(report, null, 2)}\n`);
  if (!report.passed) process.exitCode = 1;
}

await main();
