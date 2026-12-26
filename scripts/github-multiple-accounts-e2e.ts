import assert from "node:assert/strict";
import { mkdir, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { Effect } from "effect";
import { GitHubConnectorService } from "../src/main/github-connector-service";
import { type GitHubConnectorRecord, GitHubConnectorStore } from "../src/main/github-connector-store";
import { waitForProvider } from "./provider-fakes/host";

const OUT = resolve(import.meta.dirname, "../.openbot-build/github-multiple-accounts-e2e");
const API_URL = "http://openbot.invalid";
const FIRST_TOKEN = "ghu_first_account_e2e";
const SECOND_TOKEN = "ghu_second_account_e2e";
const FIRST_BOT = "ghs_first_installation_e2e";
const SECOND_BOT = "ghs_second_installation_e2e";

interface Check {
  name: string;
  passed: boolean;
}

const installations: Record<string, { account: string; token: string; repositories: string[] }> = {
  [FIRST_TOKEN]: { account: "octocat", token: FIRST_BOT, repositories: ["octocat/hello"] },
  [SECOND_TOKEN]: { account: "acme-org", token: SECOND_BOT, repositories: ["acme-org/api"] },
};

function record(login: string, userId: number, accessToken: string): GitHubConnectorRecord {
  return {
    accessToken,
    accessTokenExpiresAt: null,
    refreshToken: null,
    refreshTokenExpiresAt: null,
    login,
    userId,
    avatarUrl: null,
    mcpProxy: null,
  };
}

async function fakeFetch(input: string | URL | Request, init?: RequestInit): Promise<Response> {
  const url = new URL(typeof input === "string" ? input : input instanceof URL ? input.href : input.url);
  if (url.pathname !== "/v1/github/installation-tokens") return new Response("{}", { status: 404 });
  const authorization = new Headers(init?.headers).get("authorization") ?? "";
  const installation = installations[authorization.replace(/^Bearer /u, "")];
  if (!installation) return new Response("{}", { status: 401 });
  const expiresAt = new Date(Date.now() + 60 * 60_000).toISOString();
  return Response.json({ installations: [{ installationId: 1, ...installation, expiresAt }] });
}

const checks: Check[] = [];
function check(name: string, condition: boolean): void {
  checks.push({ name, passed: condition });
}

const waitForFile = (path: string, accept: (content: string) => boolean): Promise<string> =>
  waitForProvider(path, async () => {
    const content = await readFile(path, "utf8").catch(() => "");
    return accept(content) && content;
  });

async function checkWriteAuthor(directory: string): Promise<void> {
  let now = Date.now();
  let issued = 0;
  let renewals = 0;
  let answerTokens: () => Response | Promise<Response> = () => new Response("{}", { status: 500 });
  let holdToolList: Promise<void> = new Promise(() => undefined);
  let expireToolList = false;
  let reconnectDelayMs = 0;
  let holdWrite: Promise<void> = Promise.resolve();
  let writeStarted = Promise.withResolvers<void>();
  const writes: string[] = [];
  const tokensFor = (...accounts: string[]) => {
    issued += 1;
    const expiresAt = new Date(now + 60 * 60_000).toISOString();
    return Response.json({
      installations: accounts.map((account, index) => ({
        installationId: index + 1,
        account,
        token: `ghs_${account}_${issued}`,
        expiresAt,
        repositories: [`${account}/app`],
      })),
    });
  };
  const tools = [
    { name: "get_file", inputSchema: { type: "object" }, annotations: { readOnlyHint: true } },
    { name: "add_comment", inputSchema: { type: "object" }, annotations: { readOnlyHint: false } },
  ];
  const fetchGitHub = async (input: string | URL | Request, init?: RequestInit): Promise<Response> => {
    const url = new URL(typeof input === "string" ? input : input instanceof URL ? input.href : input.url);
    if (url.pathname === "/v1/github/installation-tokens") {
      renewals += 1;
      return answerTokens();
    }
    if (url.hostname !== "api.githubcopilot.com") return new Response("{}", { status: 404 });
    if (init?.method !== "POST") return new Response(null, { status: 405 });
    const message = JSON.parse(String(init.body));
    if (message.id === undefined) return new Response(null, { status: 202 });
    const reply = (result: unknown) => Response.json({ jsonrpc: "2.0", id: message.id, result });
    if (message.method === "initialize") {
      await new Promise((done) => setTimeout(done, reconnectDelayMs));
      return reply({
        protocolVersion: message.params.protocolVersion,
        capabilities: { tools: {} },
        serverInfo: { name: "fake-github", version: "1.0.0" },
      });
    }
    if (message.method === "tools/list") {
      if (expireToolList) {
        expireToolList = false;
        return new Response("{}", { status: 404 });
      }
      await holdToolList;
      return reply({ tools });
    }
    const token = (new Headers(init.headers).get("authorization") ?? "").replace(/^Bearer /u, "");
    writes.push(token);
    writeStarted.resolve();
    await holdWrite;
    return reply({ content: [{ type: "text", text: "done" }] });
  };
  const accounts = new GitHubConnectorStore(join(directory, "github.json"), cipher);
  await Effect.runPromise(accounts.write([record("octocat", 1, FIRST_TOKEN)]));
  const connector = new GitHubConnectorService({
    app: { clientId: "Iv23e2e", slug: "openbot-e2e" },
    store: accounts,
    toolDirectory: join(directory, "tools"),
    apiUrl: API_URL,
    openExternal: async () => undefined,
    fetch: fetchGitHub,
    now: () => now,
  });
  try {
    await Effect.runPromise(connector.load());
    await Effect.runPromise(connector.repositoryTokens("acme/app"));
    const url = connector.mcpServer()?.url;
    const secret = await Effect.runPromise(connector.mcpAuthorization());
    assert(url && secret);
    const call = async (tool: string, owner: string) => {
      const before = renewals;
      const response = await fetch(url, {
        method: "POST",
        headers: {
          accept: "application/json, text/event-stream",
          authorization: `Bearer ${secret}`,
          "content-type": "application/json",
        },
        body: JSON.stringify({
          jsonrpc: "2.0",
          id: 1,
          method: "tools/call",
          params: { name: tool, arguments: { owner, repo: "app" } },
        }),
      });
      const note = (await response.text()).includes("as @octocat");
      return { token: writes.at(-1), renewed: renewals - before, note };
    };

    const firstStarted = performance.now();
    const unknown = await call("add_comment", "acme");
    const firstElapsed = performance.now() - firstStarted;
    holdToolList = Promise.resolve();
    check("a tool list that never answers holds a write for a short time", firstElapsed < 4_000);
    check("a write before the first successful renewal names the user", unknown.token === FIRST_TOKEN && unknown.note);
    const again = await call("add_comment", "acme");
    check("a second write in the same minute does not renew", again.renewed === 0 && again.note);
    now += 61_000;
    answerTokens = () => tokensFor("acme", "globex");
    const read = await call("get_file", "acme");
    check("a read does not renew and gets no note", read.token === FIRST_TOKEN && read.renewed === 0 && !read.note);
    const back = await call("add_comment", "acme");
    check(
      "a write posts as the app one minute after the service is back",
      back.token === "ghs_acme_1" && back.renewed === 1 && !back.note,
    );
    const outside = await call("add_comment", "elsewhere");
    check(
      "a repository outside the app gets no renewal and no note",
      outside.token === FIRST_TOKEN && outside.renewed === 0 && !outside.note,
    );

    expireToolList = true;
    reconnectDelayMs = 2_500;
    const sentBeforeReconnect = writes.length;
    await call("unlisted_tool", "elsewhere");
    reconnectDelayMs = 0;
    await call("add_comment", "elsewhere");
    check("calls go on after a slow reconnect for the tool list", writes.length === sentBeforeReconnect + 2);

    now += 51 * 60_000;
    answerTokens = () => tokensFor("globex");
    await Effect.runPromise(connector.repositoryTokens("globex/app"));
    const missing = await call("add_comment", "acme");
    check(
      "a write renews and names the user when one answer leaves out the installation",
      missing.token === FIRST_TOKEN && missing.renewed === 1 && missing.note,
    );
    const kept = await call("add_comment", "globex");
    check("an early renewal keeps the valid tokens of other repositories", kept.token === "ghs_globex_2");
    now += 61_000;
    answerTokens = () => tokensFor("acme", "globex");
    const restored = await call("add_comment", "acme");
    check("a write posts as the app when the installation is back", restored.token === "ghs_acme_4" && !restored.note);

    now += 51 * 60_000;
    answerTokens = () => tokensFor("globex");
    await Effect.runPromise(connector.repositoryTokens("globex/app"));
    now += 61 * 60_000;
    await Effect.runPromise(connector.repositoryTokens("globex/app"));
    const removed = await call("add_comment", "acme");
    check(
      "a removed installation is dropped after one hour",
      removed.token === FIRST_TOKEN && removed.renewed === 0 && !removed.note,
    );

    now += 61 * 60_000;
    const slowAnswer = Promise.withResolvers<Response>();
    const heldWrite = Promise.withResolvers<void>();
    answerTokens = () => slowAnswer.promise;
    holdWrite = heldWrite.promise;
    writeStarted = Promise.withResolvers<void>();
    const sent = writes.length;
    const started = performance.now();
    const slow = call("add_comment", "globex");
    await writeStarted.promise;
    const waited = performance.now() - started;
    slowAnswer.resolve(tokensFor("globex"));
    await Effect.runPromise(connector.repositoryTokens("globex/app"));
    heldWrite.resolve();
    const late = await slow;
    check("a write waits a short time for a slow renewal", waited > 3_000 && waited < 6_000);
    check(
      "a renewal that ends during the write keeps the note and sends the write once",
      late.token === FIRST_TOKEN && late.note && writes.length === sent + 1,
    );
  } finally {
    await Effect.runPromise(connector.dispose());
  }
}

await mkdir(OUT, { recursive: true });
const root = await mkdtemp(join(tmpdir(), "openbot-github-accounts-"));
const toolDirectory = join(root, "tools");
const cipher = {
  encrypt: (value: string) => Buffer.from(value, "utf8"),
  decrypt: (value: Buffer) => value.toString("utf8"),
};
const store = new GitHubConnectorStore(join(root, "github.json"), cipher);
await Effect.runPromise(store.write([record("octocat", 1, FIRST_TOKEN), record("Acme-Dev", 2, SECOND_TOKEN)]));
const service = new GitHubConnectorService({
  app: { clientId: "Iv23e2e", slug: "openbot-e2e" },
  store,
  toolDirectory,
  apiUrl: API_URL,
  openExternal: async () => undefined,
  fetch: fakeFetch,
});

let error: string | undefined;
try {
  await Effect.runPromise(service.load());
  const status = service.status();
  check(
    "both accounts show as connected",
    status.accounts?.map((account) => `${account.login}:${account.state}`).join(",") ===
      "octocat:connected,Acme-Dev:connected",
  );
  check("first account is the shown login", status.login === "octocat");

  const own = await Effect.runPromise(service.repositoryTokens("octocat/hello"));
  check("first account repository uses first tokens", own?.user === FIRST_TOKEN && own.bot === FIRST_BOT);
  const other = await Effect.runPromise(service.repositoryTokens("acme-org/api"));
  check("second account installation uses second tokens", other?.user === SECOND_TOKEN && other.bot === SECOND_BOT);
  const sameOwner = await Effect.runPromise(service.repositoryTokens("Acme-Org/private"));
  check(
    "owner reached by second installation uses second user token",
    sameOwner?.user === SECOND_TOKEN && sameOwner.bot === null,
  );
  const ownLogin = await Effect.runPromise(service.repositoryTokens("acme-dev/notes"));
  check("second login repository uses second user token", ownLogin?.user === SECOND_TOKEN);
  const unknown = await Effect.runPromise(service.repositoryTokens("someone/else"));
  check("unknown repository uses the first account", unknown?.user === FIRST_TOKEN && unknown.bot === null);

  const tokens = await Effect.runPromise(service.accessTokens());
  check("access tokens list both accounts in order", tokens.join(",") === `${FIRST_TOKEN},${SECOND_TOKEN}`);

  const repositoriesFile = await waitForFile(join(toolDirectory, "repositories"), (content) =>
    content.includes(SECOND_BOT),
  );
  check(
    "repositories file routes both installations",
    repositoriesFile.includes(`octocat/hello\t${FIRST_BOT}`) &&
      repositoriesFile.includes(`acme-org/api\t${SECOND_BOT}`),
  );
  const ownersFile = await waitForFile(join(toolDirectory, "owners"), (content) => content.includes("acme-org"));
  check(
    "owners file routes logins and installation owners",
    ownersFile.includes(`octocat\t${FIRST_TOKEN}`) &&
      ownersFile.includes(`acme-dev\t${SECOND_TOKEN}`) &&
      ownersFile.includes(`acme-org\t${SECOND_TOKEN}`),
  );
  const hosts = await readFile(join(toolDirectory, "gh", "hosts.yml"), "utf8");
  check(
    "gh hosts file lists both users with the first as default",
    hosts.includes("user: octocat") &&
      hosts.includes("Acme-Dev") &&
      hosts.indexOf("octocat") < hosts.indexOf("Acme-Dev"),
  );

  const afterRemoval = await Effect.runPromise(service.disconnectAccount("acme-dev", false));
  check(
    "removal keeps the first account",
    afterRemoval.state === "connected" &&
      afterRemoval.accounts?.map((account) => account.login).join(",") === "octocat",
  );
  const ownersAfter = await waitForFile(join(toolDirectory, "owners"), (content) => !content.includes(SECOND_TOKEN));
  check("owners file drops the removed account", ownersAfter.includes(`octocat\t${FIRST_TOKEN}`));
  const repositoriesAfter = await waitForFile(
    join(toolDirectory, "repositories"),
    (content) => !content.includes(SECOND_BOT),
  );
  check("repositories file drops the removed installation", repositoriesAfter.includes(FIRST_BOT));
  const hostsAfter = await readFile(join(toolDirectory, "gh", "hosts.yml"), "utf8");
  check("gh hosts file drops the removed user", !hostsAfter.includes("Acme-Dev"));
  const fallback = await Effect.runPromise(service.repositoryTokens("acme-org/api"));
  check(
    "removed account repositories fall back to the first account",
    fallback?.user === FIRST_TOKEN && fallback.bot === null,
  );

  const reloaded = new GitHubConnectorStore(join(root, "github.json"), cipher);
  await Effect.runPromise(reloaded.load());
  check(
    "saved file keeps only the first account",
    reloaded
      .read()
      .map((item) => item.login)
      .join(",") === "octocat",
  );

  const damagedPath = join(root, "damaged.json");
  const damaged = new GitHubConnectorStore(damagedPath, cipher);
  await Effect.runPromise(damaged.write([record("octocat", 1, FIRST_TOKEN), record("Acme-Dev", 2, SECOND_TOKEN)]));
  const envelope = JSON.parse(await readFile(damagedPath, "utf8"));
  const otherAccounts = [{ login: "broken" }, JSON.parse(Buffer.from(envelope.accounts, "base64").toString("utf8"))[0]];
  envelope.accounts = Buffer.from(JSON.stringify(otherAccounts), "utf8").toString("base64");
  await writeFile(damagedPath, JSON.stringify(envelope));
  const damagedReload = new GitHubConnectorStore(damagedPath, cipher);
  await Effect.runPromise(damagedReload.load());
  check(
    "a bad extra account entry keeps the other accounts",
    damagedReload
      .read()
      .map((item) => item.login)
      .join(",") === "octocat,Acme-Dev",
  );
  const authorDirectory = join(root, "write-author");
  await mkdir(authorDirectory);
  await checkWriteAuthor(authorDirectory);
} catch (cause) {
  error = cause instanceof Error ? cause.message : String(cause);
} finally {
  await Effect.runPromise(service.dispose());
  await rm(root, { recursive: true, force: true });
}

const passed = !error && checks.every((item) => item.passed);
const report = `${JSON.stringify({ passed, checks, error }, null, 2)}\n`;
await writeFile(join(OUT, "report.json"), report);
process.stdout.write(report);
assert(passed, "github-multiple-accounts-e2e failed");
