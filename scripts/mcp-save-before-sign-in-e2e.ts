import assert from "node:assert/strict";
import { mkdirSync, readFileSync } from "node:fs";
import { createServer, type IncomingMessage, type ServerResponse } from "node:http";
import { resolve } from "node:path";
import { translateFor } from "@openbot/i18n";
import { createOpenBotLogger } from "@openbot/logging";
import type { Locator } from "playwright-core";
import { argument, connectChannelE2e, waitFor, writeReport } from "./channel-e2e-support";

const service = argument("service") === "test-client" ? "test-client" : "app";
const NAME = `mcp-save-before-sign-in-e2e-${service}`;
const OUT = resolve(import.meta.dirname, `../.openbot-build/${NAME}`);
mkdirSync(OUT, { recursive: true });
const openedUrls = argument("opened-urls");
assert.ok(openedUrls, "Pass --opened-urls=<file> that a recording xdg-open on the app's PATH writes.");
const openedFile: string = openedUrls;
const english = translateFor("en");
const UI_WAIT_MS = 10_000;
const DIALOG_CHANGE_MS = 1_000;
const META_URL = "https://mcp.facebook.com/ads";
const KEY_APP_URL = "https://mcp.posthog.com/mcp";
const SKIPPED_PAGE_ANIMATION = "Transition was skipped";
const OWN_CLIENT_ID = "123456789012345";
const names = {
  cancelled: "e2e-cancelled",
  refused: "e2e-refused",
  keyOnly: "e2e-key-only",
  rejected: "e2e-rejected",
  meta: "e2e-meta",
  keyApp: "e2e-key-app",
  keyAppWithHeader: "e2e-key-app-header",
  keyed: "e2e-keyed",
};

type Mode = "register" | "reject-token" | "refuse-registration" | "key-only";

async function fakeServer(mode: Mode): Promise<{ url: string; close: () => void }> {
  let origin = "";
  const json = (response: ServerResponse, status: number, body: unknown, headers: Record<string, string> = {}) => {
    response.writeHead(status, { "content-type": "application/json", ...headers });
    response.end(JSON.stringify(body));
  };
  const answer = async (request: IncomingMessage, response: ServerResponse) => {
    const path = request.url ?? "";
    if (path === "/mcp") {
      const metadata = `Bearer resource_metadata="${origin}/.well-known/oauth-protected-resource/mcp"`;
      json(response, 401, {}, mode === "key-only" ? {} : { "www-authenticate": metadata });
    } else if (mode === "key-only") json(response, 404, {});
    else if (path.startsWith("/.well-known/oauth-protected-resource"))
      json(response, 200, { resource: `${origin}/mcp`, authorization_servers: [origin] });
    else if (path.startsWith("/.well-known/oauth-authorization-server"))
      json(response, 200, {
        issuer: origin,
        authorization_endpoint: `${origin}/authorize`,
        token_endpoint: `${origin}/token`,
        registration_endpoint: `${origin}/register`,
        response_types_supported: ["code"],
        grant_types_supported: ["authorization_code"],
        code_challenge_methods_supported: ["S256"],
        token_endpoint_auth_methods_supported: ["none"],
      });
    else if (path === "/register" && mode !== "refuse-registration") {
      let body = "";
      for await (const chunk of request) body += String(chunk);
      json(response, 201, { ...JSON.parse(body), client_id: "e2e-client" });
    } else if (path === "/token" && mode === "reject-token")
      json(response, 200, { access_token: "e2e-token", token_type: "Bearer", expires_in: 3600 });
    else if (path === "/register") json(response, 403, { error: "access_denied" });
    else json(response, 404, {});
  };
  const server = createServer((request, response) => void answer(request, response));
  await new Promise<void>((done) => server.listen(0, "127.0.0.1", done));
  const address = server.address();
  assert.ok(address && typeof address === "object");
  origin = `http://127.0.0.1:${address.port}`;
  return { url: `${origin}/mcp`, close: () => server.close() };
}

interface Report {
  service: string;
  passed: boolean;
  keptAfterCancel?: boolean;
  signInAppReadyOnCustomServer?: boolean;
  keptAfterRefusedRegistration?: boolean;
  keptAfterRejectedToken?: boolean;
  keyRefusalStillStops?: boolean;
  keyAppOpensSignIn?: boolean;
  keyAppKeptWithEdit?: boolean;
  keyAppWithHeaderSignsIn?: boolean;
  keyAppNeedsSignIn?: boolean;
  changeKeyOpensKeyAccount?: boolean;
  metaKeptAfterCancel?: boolean;
  metaCallbackShown?: boolean;
  metaSignInHost?: string;
  metaUsesOwnClient?: boolean;
  failure?: string;
  pageAtFailure?: string;
  pageErrors?: string[];
}

const report: Report = { service, passed: false };
const pageErrors: string[] = [];
const [register, refuse, keyOnly, reject] = await Promise.all([
  fakeServer("register"),
  fakeServer("refuse-registration"),
  fakeServer("key-only"),
  fakeServer("reject-token"),
]);
const session = await connectChannelE2e(NAME, service);
const { page } = session;
page.setDefaultTimeout(UI_WAIT_MS);
page.on("pageerror", (error) => {
  if (!error.message.includes(SKIPPED_PAGE_ANIMATION)) pageErrors.push(error.stack || error.message || error.name);
});
const serverId = await page.evaluate(async (joined) => {
  if (!joined) return "local";
  const remote = (await window.openbot.servers.list()).find((server) => server.id !== "local");
  if (!remote) throw new Error("The test client has no joined server.");
  return remote.id;
}, service === "test-client");

const stored = () => page.evaluate((id) => window.openbot.agent.listMcpServers(id), serverId);
const isStored = async (name: string) => (await stored()).some((row) => row.name === name);
const removeRows = async () => {
  const mine = new Set(Object.values(names));
  for (const row of await stored())
    if (mine.has(row.name))
      await page.evaluate(({ id, mcpServerId }) => window.openbot.agent.removeMcpServer({ mcpServerId }, id), {
        id: serverId,
        mcpServerId: row.id,
      });
};
const press = async (target: Locator, timeout = UI_WAIT_MS) => {
  await target.waitFor({ timeout });
  await target.evaluate(
    (element) => {
      const options = { bubbles: true, button: 0, pointerType: "mouse" };
      element.dispatchEvent(new PointerEvent("pointerdown", options));
      element.dispatchEvent(new PointerEvent("pointerup", options));
      element.dispatchEvent(new MouseEvent("click", options));
    },
    undefined,
    { timeout },
  );
};
const button = (name: string) => page.getByRole("button", { name, exact: true });
const formSave = () => button(english("common.save")).last();
const clientId = page.getByLabel(english("mcp.panel.clientId"), { exact: true });
const opened = () => readFileSync(openedFile, "utf8").split("\n").filter(Boolean);

async function openForm(name: string, url: string, header?: { key: string; value: string }): Promise<void> {
  await press(button(english("app.rail.agents")).first());
  await press(button(english("marketplace.title")).first());
  await press(button(english("marketplace.app.addCustom")));
  await press(page.getByRole("tab", { name: "Streamable HTTP" }));
  await page.getByLabel(english("mcp.panel.name"), { exact: true }).fill(name);
  await page.getByLabel(english("mcp.panel.serverUrl"), { exact: true }).fill(url);
  if (header) {
    await page.getByLabel(english("mcp.panel.headerKey", { position: 1 }), { exact: true }).fill(header.key);
    await page.getByLabel(english("mcp.panel.headerValue", { position: 1 }), { exact: true }).fill(header.value);
  }
}
async function cancelSignInDialogs(): Promise<void> {
  const cancelNames = [english("mcp.panel.cancelSignIn"), english("common.cancel")];
  let closedReads = 0;
  await waitFor(
    page,
    "the sign-in dialogs close",
    async () => {
      const open = page.getByRole("dialog");
      closedReads = (await open.count()) === 0 ? closedReads + 1 : 0;
      for (const name of cancelNames) {
        const cancel = open.getByRole("button", { name, exact: true }).first();
        if (await cancel.isVisible()) {
          await press(cancel, DIALOG_CHANGE_MS).catch(() => undefined);
          break;
        }
      }
      return closedReads;
    },
    (reads) => reads >= 3,
    20_000,
  );
}

async function keyAppSignsIn(name: string): Promise<boolean> {
  const before = opened().length;
  await press(formSave());
  await waitStored(name);
  await page.getByRole("dialog").last().waitFor();
  const pages = await waitFor(
    page,
    `the sign-in page of ${name} opens`,
    async () => opened().slice(before),
    (all) => all.length > 0,
    UI_WAIT_MS * 2,
  );
  await cancelSignInDialogs();
  await page.getByRole("heading", { name: "PostHog", exact: true, level: 3 }).first().waitFor();
  await button(english("customProvider.list.editLabel", { name })).waitFor();
  return new URL(pages[0] ?? "").hostname.endsWith("posthog.com");
}

const waitStored = (name: string) => waitFor(page, `${name} is stored`, () => isStored(name), Boolean, UI_WAIT_MS);
const screenshot = (name: string) => page.screenshot({ path: resolve(OUT, `${name}.png`) });

try {
  await removeRows();
  await page.reload({ timeout: 30_000 });
  await button(english("marketplace.title")).first().waitFor({ timeout: 30_000 });

  await openForm(names.cancelled, register.url);
  await press(formSave());
  await waitStored(names.cancelled);
  await page.getByRole("heading", { name: names.cancelled, level: 3 }).waitFor();
  const cancel = button(english("mcp.panel.cancelSignIn")).first();
  if (service === "app") {
    await press(cancel);
    await cancel.waitFor({ state: "detached" });
  }
  report.keptAfterCancel = await isStored(names.cancelled);
  await press(button(english("common.edit")).first());
  await clientId.waitFor();
  report.signInAppReadyOnCustomServer = await clientId.isEnabled();

  await openForm(names.refused, refuse.url);
  await press(button(english("mcp.panel.signIn")));
  const refusedText = english("error.backend.mcpRegistrationRefused");
  await page.getByText(refusedText, { exact: true }).first().waitFor();
  await press(formSave());
  await waitStored(names.refused);
  report.keptAfterRefusedRegistration = true;

  if (service === "app") {
    const seen = opened().length;
    await openForm(names.rejected, reject.url);
    await press(button(english("mcp.panel.signIn")));
    const [signInPage] = await waitFor(
      page,
      "the sign-in page opens",
      async () => opened().slice(seen),
      (all) => all.length > 0,
      UI_WAIT_MS,
    );
    const query = new URL(signInPage ?? "").searchParams;
    await fetch(`${query.get("redirect_uri")}?code=e2e&state=${query.get("state")}`);
    const notAccepted = english("error.backend.mcpSignInNotAccepted");
    await page.getByText(notAccepted, { exact: true }).first().waitFor();
    await press(formSave());
    await waitStored(names.rejected);
    report.keptAfterRejectedToken = true;
  }

  await openForm(names.keyOnly, keyOnly.url);
  await press(formSave());
  await page.getByRole("alert").filter({ hasText: /\S/ }).first().waitFor();
  report.keyRefusalStillStops = !(await isStored(names.keyOnly)) && (await formSave().isVisible());

  await openForm(names.keyAppWithHeader, KEY_APP_URL, { key: "x-posthog-project-id", value: "1" });
  report.keyAppWithHeaderSignsIn = await keyAppSignsIn(names.keyAppWithHeader);
  await screenshot("key-app-header-page");
  await page.evaluate(
    async ({ id, name }) => {
      const row = (await window.openbot.agent.listMcpServers(id)).find((candidate) => candidate.name === name);
      if (row) await window.openbot.agent.removeMcpServer({ mcpServerId: row.id }, id);
    },
    { id: serverId, name: names.keyAppWithHeader },
  );
  await openForm(names.keyApp, KEY_APP_URL);
  report.keyAppOpensSignIn = await keyAppSignsIn(names.keyApp);
  await screenshot("key-app-page");
  await press(button(english("customProvider.list.editLabel", { name: names.keyApp })));
  await clientId.waitFor();
  report.keyAppKeptWithEdit = (await isStored(names.keyApp)) && (await clientId.isEnabled());

  await clientId.fill(OWN_CLIENT_ID);
  await press(button(english("mcp.panel.saveApp")));
  await page.getByText(english("mcp.panel.appSaved"), { exact: true }).waitFor();
  await page.evaluate(
    ({ id, name, url }) =>
      window.openbot.agent.saveMcpServer(
        {
          config: {
            id: "",
            name,
            transport: "http",
            enabled: false,
            command: "",
            args: [],
            env: [],
            envPassthrough: [],
            workingDirectory: "",
            url,
            headers: [{ key: "Authorization", value: "Bearer e2e-key" }],
          },
        },
        id,
      ),
    { id: serverId, name: names.keyed, url: `${KEY_APP_URL}#account-e2e-keyed` },
  );
  if (service === "app")
    report.keyAppNeedsSignIn = await waitFor(
      page,
      "the key app account needs a sign-in",
      () =>
        page.evaluate(
          async ({ id, name }) => {
            const row = (await window.openbot.agent.listMcpServers(id)).find((candidate) => candidate.name === name);
            const states = await window.openbot.agent.listMcpSignIns(id);
            return states.some((state) => state.mcpServerId === row?.id && state.needsSignIn);
          },
          { id: serverId, name: names.keyApp },
        ),
      Boolean,
      UI_WAIT_MS * 2,
    );
  await press(button(english("app.rail.agents")).first());
  await press(button(english("marketplace.title")).first());
  await press(page.getByRole("button", { name: /^PostHog/ }).first());
  const changeKey = button(english("provider.settings.changeKey"));
  await changeKey.waitFor();
  await screenshot("key-app-two-accounts");
  await press(changeKey);
  const keyField = page.getByRole("dialog").last().getByRole("textbox", { name: "Personal API key" });
  report.changeKeyOpensKeyAccount = await keyField.waitFor().then(
    () => true,
    () => false,
  );
  await cancelSignInDialogs();

  await openForm(names.meta, META_URL);
  await press(formSave());
  await waitStored(names.meta);
  const dialog = page.getByRole("dialog").last();
  await dialog.waitFor();
  await screenshot("meta-sign-in");
  await cancelSignInDialogs();
  await page.getByRole("heading", { name: "Meta Ads", exact: true, level: 3 }).first().waitFor();
  report.metaKeptAfterCancel = await isStored(names.meta);
  await screenshot("meta-page");
  await press(button(english("customProvider.list.editLabel", { name: names.meta })));
  await clientId.waitFor();
  report.metaCallbackShown = await page.getByText("https://openbot.run/oauth/mcp-callback").first().isVisible();
  await clientId.fill(OWN_CLIENT_ID);
  await press(button(english("mcp.panel.saveApp")));
  await page.getByText(english("mcp.panel.appSaved"), { exact: true }).waitFor();
  await screenshot("meta-edit");
  await press(button(english("common.cancel")).last());
  const before = opened().length;
  await press(button(english("provider.account.signInAgain")).first());
  const signIn = page.getByRole("dialog").last();
  await signIn.waitFor();
  const start = signIn.getByRole("button", { name: /sign in/i }).first();
  if (opened().length === before && (await start.isVisible())) await press(start);
  const urls = await waitFor(
    page,
    "the Facebook page opens",
    async () => opened().slice(before),
    (all) => all.length > 0,
    UI_WAIT_MS,
  );
  const authorize = new URL(urls[0] ?? "");
  report.metaSignInHost = authorize.host;
  report.metaUsesOwnClient = authorize.searchParams.get("client_id") === OWN_CLIENT_ID;
  report.passed =
    report.keptAfterCancel === true &&
    report.signInAppReadyOnCustomServer === true &&
    report.keptAfterRefusedRegistration === true &&
    (service !== "app" || report.keptAfterRejectedToken === true) &&
    report.keyRefusalStillStops === true &&
    report.keyAppOpensSignIn === true &&
    report.keyAppKeptWithEdit === true &&
    report.keyAppWithHeaderSignsIn === true &&
    (service !== "app" || report.keyAppNeedsSignIn === true) &&
    report.changeKeyOpensKeyAccount === true &&
    report.metaKeptAfterCancel === true &&
    report.metaCallbackShown === true &&
    report.metaUsesOwnClient === true &&
    pageErrors.length === 0;
} catch (error) {
  report.failure = error instanceof Error ? error.message : String(error);
  report.pageAtFailure = (await page.locator("body").ariaSnapshot()).slice(-4_000);
  await screenshot("failure");
} finally {
  report.pageErrors = pageErrors;
  await removeRows();
  const path = writeReport(NAME, report);
  createOpenBotLogger(NAME).info("Wrote the report.", { report: path, passed: report.passed });
  for (const server of [register, refuse, keyOnly, reject]) server.close();
  await session.close();
}

assert.ok(report.passed, "A new MCP server was not kept, or its sign-in app was not used.");
process.exit(0);
