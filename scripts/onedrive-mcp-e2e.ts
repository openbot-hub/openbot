import assert from "node:assert/strict";
import { mkdir, writeFile } from "node:fs/promises";
import { resolve } from "node:path";
import {
  decodeOneDriveFolders,
  ONEDRIVE_FOLDERS_HEADER,
  ONEDRIVE_MAX_FOLDERS,
  ONEDRIVE_MCP_PLUGINS,
  ONEDRIVE_MCP_URL,
  ONEDRIVE_SCOPES,
  ONEDRIVE_SLUG,
  oneDriveFolderList,
  oneDriveFoldersOf,
  withOneDriveFolders,
} from "@openbot/contracts/onedrive-mcp";
import type { DynamicRecord } from "@openbot/contracts/runtime-values";
import { Effect } from "effect";
import { strToU8, zipSync } from "fflate";
import { z } from "zod";
import { McpOAuth, type McpOAuthRecord } from "../src/backend/mcp-oauth-provider";
import { McpOAuthProxy, mcpOAuthProxyRoute } from "../src/backend/mcp-oauth-proxy";
import { handleMicrosoftGraphMcpRequest } from "../src/backend/microsoft-graph-mcp";
import { MICROSOFT_CLIENT_ID } from "../src/backend/microsoft-mcp-sign-in";
import { officeText } from "../src/backend/office-text";
import { MARKETPLACE_APP_IDS } from "../src/backend/openbot-tools";

const OUT = resolve(import.meta.dirname, "../.openbot-build/onedrive-mcp-e2e");
const GRAPH = "https://graph.microsoft.com/v1.0";
const DOWNLOADS = "https://files.example.com/";
const DRIVE = "0123456789ABCDEF";
const OTHER_DRIVE = "FEDCBA9876543210";
const LARGE_FILE_BYTES = 26 * 1024 * 1024;

const itemSchema = z.object({
  id: z.string(),
  name: z.string(),
  type: z.enum(["file", "folder"]),
  path: z.string().nullable(),
  link: z.string().nullable(),
});
const foldersSchema = z.object({ folders: z.array(z.object({ path: z.string(), available: z.boolean() })) });
const listSchema = z.object({
  folder: itemSchema,
  items: z.array(itemSchema),
  hiddenItems: z.number(),
  nextPageToken: z.string().nullable(),
});
const searchSchema = z.object({ results: z.array(itemSchema), moreResults: z.boolean() });
const fileSchema = z.object({ file: itemSchema });
const textSchema = z.object({
  file: itemSchema,
  text: z.string(),
  nextOffset: z.number().nullable(),
  note: z.string().nullable(),
});
const toolCallSchema = z.object({
  result: z.object({ isError: z.boolean().optional(), content: z.array(z.object({ text: z.string() })) }),
});
const toolListSchema = z.object({ result: z.object({ tools: z.array(z.object({ name: z.string() })) }) });

interface FakeItem {
  id: string;
  path: string;
  folder?: true;
  drive?: string;
  shortcut?: true;
  noPath?: true;
  size?: number;
  bytes?: Uint8Array;
}

const report: { name: string; pass: true }[] = [];

async function check(name: string, run: () => Promise<void> | void) {
  await run();
  report.push({ name, pass: true });
}

function office(parts: Record<string, string>): Uint8Array {
  return zipSync(Object.fromEntries(Object.entries(parts).map(([name, xml]) => [name, strToU8(xml)])));
}

const docx = office({
  "word/document.xml":
    '<?xml version="1.0"?><w:document><w:body><w:p><w:r><w:t>Launch plan &amp; budget</w:t></w:r></w:p><w:p><w:r><w:t>Owner:</w:t><w:tab/><w:t>Alex</w:t></w:r></w:p></w:body></w:document>',
});
const xlsx = office({
  "xl/workbook.xml":
    '<workbook><sheets><sheet name="Costs" sheetId="1" r:id="rId2"/><sheet name="Notes" sheetId="2" r:id="rId1"/></sheets></workbook>',
  "xl/_rels/workbook.xml.rels":
    '<Relationships><Relationship Id="rId1" Target="worksheets/sheet1.xml"/><Relationship Id="rId2" Target="/xl/worksheets/sheet2.xml"/></Relationships>',
  "xl/sharedStrings.xml": "<sst><si><t>Rent</t></si><si><r><t>Check </t></r><r><t>twice</t></r></si></sst>",
  "xl/worksheets/sheet1.xml": '<worksheet><sheetData><row><c r="A1" t="s"><v>1</v></c></row></sheetData></worksheet>',
  "xl/worksheets/sheet2.xml":
    '<worksheet><sheetData><row><c r="A1" t="s"><v>0</v></c><c r="B1"><f>40+2</f><v>42</v></c></row></sheetData></worksheet>',
});
const pptx = office({
  "ppt/presentation.xml":
    '<p:presentation><p:sldIdLst><p:sldId id="256" r:id="rId2"/><p:sldId id="257" r:id="rId1"/></p:sldIdLst></p:presentation>',
  "ppt/_rels/presentation.xml.rels":
    '<Relationships><Relationship Id="rId1" Target="slides/slide1.xml"/><Relationship Id="rId2" Target="slides/slide2.xml"/></Relationships>',
  "ppt/slides/slide1.xml": "<p:sld><a:p><a:r><a:t>Second</a:t></a:r></a:p></p:sld>",
  "ppt/slides/slide2.xml": "<p:sld><a:p><a:r><a:t>First</a:t></a:r></a:p></p:sld>",
});

function pdf(line: string): Uint8Array {
  const stream = `BT /F1 12 Tf 20 700 Td (${line}) Tj ET`;
  const objects = [
    "<< /Type /Catalog /Pages 2 0 R >>",
    "<< /Type /Pages /Kids [4 0 R] /Count 1 >>",
    "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>",
    "<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Resources << /Font << /F1 3 0 R >> >> /Contents 5 0 R >>",
    `<< /Length ${stream.length} >>\nstream\n${stream}\nendstream`,
  ];
  let body = "%PDF-1.4\n";
  const offsets = objects.map((object, index) => {
    const offset = body.length;
    body += `${index + 1} 0 obj\n${object}\nendobj\n`;
    return offset;
  });
  const xref = body.length;
  body += `xref\n0 6\n0000000000 65535 f \n${offsets.map((offset) => `${String(offset).padStart(10, "0")} 00000 n \n`).join("")}`;
  return strToU8(`${body}trailer\n<< /Size 6 /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`);
}

const longText = Array.from({ length: 9_000 }, (_, index) => `Row ${index + 1} é`).join("\n");
const items: readonly FakeItem[] = [
  { id: "root", path: "/", folder: true },
  { id: "docs", path: "/Docs", folder: true },
  { id: "plan", path: "/Docs/Plan.docx", bytes: docx },
  { id: "costs", path: "/Docs/Costs.xlsx", bytes: xlsx, noPath: true },
  { id: "deck", path: "/Docs/Deck.pptx", bytes: pptx },
  { id: "brief", path: "/Docs/Brief.pdf", bytes: pdf("Brief for the launch") },
  { id: "long", path: "/Docs/Long.txt", bytes: strToU8(longText) },
  { id: "photo", path: "/Docs/Photo.jpg", bytes: new Uint8Array([1, 2, 3]) },
  { id: "large", path: "/Docs/Large.pdf", size: LARGE_FILE_BYTES },
  { id: "broken", path: "/Docs/Broken.docx", bytes: strToU8("not a zip file") },
  { id: "plainhttp", path: "/Docs/Unsafe.txt", bytes: strToU8("unsafe") },
  { id: "link", path: "/Docs/Shared", folder: true, shortcut: true },
  { id: "sub", path: "/Docs/Team", folder: true },
  { id: "deep", path: "/Docs/Team/Plan notes.md", bytes: strToU8("# Notes") },
  { id: "docs2", path: "/Docs2", folder: true },
  { id: "docs2file", path: "/Docs2/Plan secret.txt", bytes: strToU8("secret") },
  { id: "private", path: "/Private", folder: true },
  { id: "privatefile", path: "/Private/Plan salary.txt", bytes: strToU8("secret"), noPath: true },
  { id: "special", path: "/Área, 100% #1", folder: true },
  { id: "specialfile", path: "/Área, 100% #1/Über plan.txt", bytes: strToU8("special") },
  { id: "otherplan", path: "/Docs/Plan other.txt", drive: OTHER_DRIVE, bytes: strToU8("other person") },
];

function parentPath(item: FakeItem): string {
  const parent = item.path.slice(0, item.path.lastIndexOf("/"));
  return `/drive/root:${parent.split("/").map(encodeURIComponent).join("/")}`;
}

function graphItem(item: FakeItem, from: "search" | "item"): DynamicRecord {
  const drive = item.drive ?? DRIVE;
  return {
    id: item.id,
    name: item.path === "/" ? "root" : item.path.slice(item.path.lastIndexOf("/") + 1),
    size: item.size ?? item.bytes?.length ?? 0,
    webUrl: `https://onedrive.example.com/${item.id}`,
    lastModifiedDateTime: "2026-12-01T10:00:00Z",
    parentReference: {
      driveId: from === "search" ? drive.toLowerCase().replace(/^0+/u, "") : drive,
      ...(item.path === "/" || (from === "search" && item.noPath) ? {} : { path: parentPath(item) }),
    },
    ...(item.path === "/" ? { root: {} } : {}),
    ...(item.folder ? { folder: { childCount: 1 } } : { file: { mimeType: "application/octet-stream" } }),
    ...(item.shortcut ? { remoteItem: { id: "remote", parentReference: { driveId: OTHER_DRIVE } } } : {}),
  };
}

interface SeenRequest {
  method: string;
  url: string;
  authorization: string | null;
}

const graphRequests: SeenRequest[] = [];
const downloads: SeenRequest[] = [];

function graphAnswer(url: URL): Response {
  const path = url.pathname.slice("/v1.0".length);
  const missing = Response.json({ error: { message: "Item not found" } }, { status: 404 });
  if (path === "/me") return Response.json({ id: "user-1" });
  if (path === "/me/drive/root") return Response.json(graphItem(items[0] ?? { id: "", path: "/" }, "item"));
  if (path.startsWith("/me/drive/root:/")) {
    const wanted = decodeURIComponent(path.slice("/me/drive/root:".length)).toLowerCase();
    const item = items.find((entry) => !entry.drive && entry.path.toLowerCase() === wanted);
    return item ? Response.json(graphItem(item, "item")) : missing;
  }
  const match = /^\/me\/drive\/items\/([^/]+)(\/.*)?$/u.exec(path);
  const item = items.find((entry) => entry.id === decodeURIComponent(match?.[1] ?? ""));
  if (!item) return missing;
  const action = match?.[2] ?? "";
  if (action === "") return Response.json(graphItem(item, "item"));
  if (action === "/content") {
    const scheme = item.id === "plainhttp" ? DOWNLOADS.replace("https:", "http:") : DOWNLOADS;
    return new Response(null, { status: 302, headers: { location: `${scheme}${item.id}?tempauth=1` } });
  }
  if (action === "/children") {
    const top = Number(url.searchParams.get("$top"));
    const skip = Number(url.searchParams.get("$skiptoken") ?? 0);
    const base = item.path === "/" ? "/" : `${item.path}/`;
    const children = items.filter(
      (entry) =>
        !entry.drive &&
        entry.path !== "/" &&
        entry.path.startsWith(base) &&
        !entry.path.slice(base.length).includes("/"),
    );
    return Response.json({
      value: children.slice(skip, skip + top).map((entry) => graphItem(entry, "search")),
      ...(children.length > skip + top
        ? { "@odata.nextLink": `${GRAPH}/me/drive/items/${item.id}/children?$top=${top}&$skipToken=${skip + top}` }
        : {}),
    });
  }
  if (action.startsWith("/search(")) {
    const word = decodeURIComponent(action).slice("/search(q='".length, -2).replaceAll("''", "'").toLowerCase();
    const found = items.filter((entry) => entry.path !== "/" && entry.path.toLowerCase().includes(word));
    return Response.json({ value: found.map((entry) => graphItem(entry, "search")) });
  }
  return missing;
}

function fakeFetch(realFetch: typeof fetch): typeof fetch {
  return Object.assign(
    async (input: string | URL | Request, init?: RequestInit): Promise<Response> => {
      const url = new URL(input instanceof Request ? input.url : input);
      if (url.hostname === "127.0.0.1") return realFetch(input, init);
      const seen = {
        method: init?.method ?? "GET",
        url: url.href,
        authorization: new Headers(init?.headers).get("authorization"),
      };
      if (url.href.startsWith(`${GRAPH}/`)) {
        graphRequests.push(seen);
        return graphAnswer(url);
      }
      if (url.href.startsWith(DOWNLOADS)) {
        downloads.push(seen);
        const bytes = items.find((item) => item.id === url.pathname.slice(1))?.bytes;
        return bytes ? new Response(new Uint8Array(bytes)) : new Response(null, { status: 404 });
      }
      if (url.pathname.endsWith("/.well-known/openid-configuration"))
        return Response.json({
          issuer: "https://login.microsoftonline.com/{tenantid}/v2.0",
          authorization_endpoint: "https://login.microsoftonline.com/common/oauth2/v2.0/authorize",
          token_endpoint: "https://login.microsoftonline.com/common/oauth2/v2.0/token",
          response_types_supported: ["code", "id_token"],
        });
      if (url.href === "https://login.microsoftonline.com/common/oauth2/v2.0/token")
        return Response.json({
          token_type: "Bearer",
          access_token: "ms-access",
          refresh_token: "ms-refresh",
          expires_in: 3600,
          scope: ONEDRIVE_SCOPES,
        });
      return new Response(null, { status: 404 });
    },
    { preconnect: realFetch.preconnect },
  );
}

function adversarialXml(size: number): string {
  return `<w:document>${'<w:p a="'.repeat(size / 8)}`;
}

async function runLocalChecks() {
  await check("catalog-entry", () => {
    const plugin = ONEDRIVE_MCP_PLUGINS[0];
    assert.equal(plugin?.slug, ONEDRIVE_SLUG);
    const server = plugin?.apps[0]?.server;
    assert.ok(server?.transport === "http");
    assert.equal(server.url, ONEDRIVE_MCP_URL);
    assert.ok(MARKETPLACE_APP_IDS.includes(ONEDRIVE_SLUG));
    assert.match(decodeURIComponent(plugin?.iconUrl ?? ""), /<svg [^>]+>.+<\/svg>$/u);
  });

  await check("scopes-ask-only-for-reading", () => {
    assert.deepEqual(
      ONEDRIVE_SCOPES.split(" ").filter((scope) => scope.includes(".")),
      ["User.Read", "Files.Read"],
    );
  });

  await check("folder-list-text", () => {
    assert.deepEqual(oneDriveFolderList(" Docs \n\n/docs/\n/Área, 100% #1/Sub"), {
      folders: ["/Docs", "/Área, 100% #1/Sub"],
      invalid: null,
    });
    assert.deepEqual(oneDriveFolderList("/"), { folders: ["/"], invalid: null });
    for (const path of ["/Docs/../Private", "/Docs//Team", "C:\\Docs", "/Docs/*", "."])
      assert.deepEqual(oneDriveFolderList(path), { folders: null, invalid: "path", path });
    const many = Array.from({ length: ONEDRIVE_MAX_FOLDERS + 1 }, (_, index) => `/F${index}`).join("\n");
    assert.deepEqual(oneDriveFolderList(many), { folders: null, invalid: "count" });
  });

  await check("folder-header-round-trip", () => {
    const folders = ["/Área, 100% #1", "/Docs/日本語"];
    const other = { key: "X-Other", value: "1" };
    const headers = withOneDriveFolders(
      [{ key: ONEDRIVE_FOLDERS_HEADER.toLowerCase(), value: "/Old" }, other],
      folders,
    );
    assert.equal(headers.length, 2);
    assert.match(headers[1]?.value ?? "", /^[\x21-\x7e]+$/u);
    assert.deepEqual(oneDriveFoldersOf(headers), folders);
    assert.deepEqual(withOneDriveFolders(headers, []), [other]);
    for (const value of ["/Docs%2FPrivate", "/Docs/%2E%2E", "/%zz"]) assert.equal(decodeOneDriveFolders(value), null);
  });

  await check("office-text", () => {
    assert.equal(officeText(docx, "docx").text, "Launch plan & budget\nOwner:\tAlex");
    assert.equal(
      officeText(xlsx, "xlsx").text,
      "--- sheet Costs ---\nA1: Rent\tB1: 42\n--- sheet Notes ---\nA1: Check twice",
    );
    assert.equal(officeText(pptx, "pptx").text, "--- slide 1 ---\nFirst\n--- slide 2 ---\nSecond");
  });

  await check("office-text-stays-fast-on-hostile-files", () => {
    const started = performance.now();
    const size = 7 * 1024 * 1024;
    officeText(office({ "word/document.xml": adversarialXml(size) }), "docx");
    officeText(office({ "word/document.xml": "<".repeat(size) }), "docx");
    officeText(office({ "word/document.xml": `<w:t>${"&".repeat(size)}</w:t>` }), "docx");
    officeText(office({ "xl/worksheets/sheet1.xml": `<c ${" r".repeat(size / 2)}>` }), "xlsx");
    officeText(office({ "xl/worksheets/sheet1.xml": `<c ${'r="'.repeat(size / 3)}>` }), "xlsx");
    const long = officeText(office({ "word/document.xml": `<w:t>${"x".repeat(size)}</w:t>` }), "docx");
    assert.equal(long.complete, false);
    assert.ok(performance.now() - started < 10_000, `took ${performance.now() - started} ms`);
    assert.throws(() => officeText(office({ "word/document.xml": "x".repeat(9 * 1024 * 1024) }), "docx"));
  });

  await check("sign-in-challenge", async () => {
    const response = await Effect.runPromise(
      handleMicrosoftGraphMcpRequest(ONEDRIVE_MCP_URL, {
        method: "POST",
        headers: new Headers({ "content-type": "application/json" }),
        body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "tools/list" }),
      }),
    );
    assert.equal(response.status, 401);
  });
}

async function runProxyChecks() {
  const records = new Map<string, McpOAuthRecord>();
  let openedUrl: URL | null = null;
  const realFetch = globalThis.fetch;
  globalThis.fetch = fakeFetch(realFetch);
  const oauth = new McpOAuth({
    storage: {
      read: (key) => records.get(key) ?? null,
      write: (key, record) => Effect.sync(() => void records.set(key, record)),
      clear: (key) => Effect.sync(() => void records.delete(key)),
    },
    redirectUrl: "http://127.0.0.1:28417/mcp-auth",
    microsoftSignIn: { clientId: MICROSOFT_CLIENT_ID },
    lookup: () => Effect.succeed(["20.190.159.0"]),
    openExternal: async (url) => {
      openedUrl = new URL(url);
      oauth.receiveAuthorizationCode(openedUrl.searchParams.get("state") ?? "", "e2e-code");
    },
  });
  let row: { key: string; value: string }[] = [];
  const routeId = mcpOAuthProxyRoute("srv-onedrive", ONEDRIVE_MCP_URL);
  const proxy = new McpOAuthProxy({
    settings: null,
    target: (route) =>
      route === routeId
        ? oauth
            .accessToken(ONEDRIVE_MCP_URL)
            .pipe(
              Effect.map((token) => (token ? { url: ONEDRIVE_MCP_URL, name: "onedrive", headers: row, token } : null)),
            )
        : Effect.succeed(null),
    refresh: (url, rejected) => oauth.refreshAccessToken(url, rejected),
    scopeRefused: () => Effect.succeed("sign-in"),
    signInEnded: (url) => !oauth.signedIn(url),
    signInNeeded: (url) => oauth.needsSignIn(url),
  });
  const choose = (...folders: string[]) => {
    row = withOneDriveFolders(row, folders);
  };

  try {
    await check("sign-in-asks-microsoft-for-read-scopes", async () => {
      const attempt = oauth.signIn(ONEDRIVE_MCP_URL);
      assert.ok(attempt);
      assert.equal(await Effect.runPromise(attempt.begin()), true);
      await Effect.runPromise(attempt.complete());
      assert.equal(openedUrl?.origin, "https://login.microsoftonline.com");
      assert.equal(openedUrl?.searchParams.get("scope"), ONEDRIVE_SCOPES);
      assert.equal(openedUrl?.searchParams.get("client_id"), MICROSOFT_CLIENT_ID);
      assert.equal(oauth.signedIn(ONEDRIVE_MCP_URL), true);
    });

    const endpoint = await Effect.runPromise(proxy.route(routeId));
    const send = async (method: string, params: DynamicRecord, headers: Record<string, string> = {}) => {
      const response = await realFetch(endpoint.url, {
        method: "POST",
        headers: {
          ...headers,
          authorization: `Bearer ${endpoint.bearer}`,
          "content-type": "application/json",
          accept: "application/json, text/event-stream",
        },
        body: JSON.stringify({ jsonrpc: "2.0", id: 1, method, params }),
      });
      assert.equal(response.status, 200);
      const text = await response.text();
      const data = text.startsWith("{") ? text : (/^data: (.+)$/mu.exec(text)?.[1] ?? "");
      return JSON.parse(data);
    };
    const call = async (name: string, args: DynamicRecord = {}, headers: Record<string, string> = {}) => {
      const { result } = toolCallSchema.parse(await send("tools/call", { name, arguments: args }, headers));
      return { failed: result.isError === true, text: result.content[0]?.text ?? "" };
    };
    const answer = async <T>(schema: z.ZodType<T>, name: string, args: DynamicRecord = {}): Promise<T> => {
      const { failed, text } = await call(name, args);
      assert.equal(failed, false, text);
      return schema.parse(JSON.parse(text));
    };
    const refused = async (name: string, args: DynamicRecord, pattern: RegExp) => {
      const { failed, text } = await call(name, args);
      assert.equal(failed, true, `${name} ${JSON.stringify(args)} must fail: ${text}`);
      assert.match(text, pattern);
      return text;
    };
    const names = (list: { name: string }[]) => list.map(({ name }) => name).sort();

    await check("only-read-tools", async () => {
      const listed = toolListSchema.parse(await send("tools/list", {}));
      assert.deepEqual(names(listed.result.tools), [
        "get_file",
        "list_allowed_folders",
        "list_folder",
        "read_file",
        "search_files",
      ]);
    });

    await check("no-folder-no-files", async () => {
      const before = graphRequests.length;
      await refused("list_allowed_folders", {}, /has not chosen OneDrive folders/u);
      await refused("list_folder", { folder: "/" }, /has not chosen OneDrive folders/u);
      await refused("search_files", { query: "plan" }, /has not chosen OneDrive folders/u);
      await refused("get_file", { file: "plan" }, /has not chosen OneDrive folders/u);
      await refused("read_file", { file: "/Docs/Plan.docx" }, /has not chosen OneDrive folders/u);
      assert.deepEqual(
        graphRequests.slice(before).filter(({ url }) => url.includes("/me/drive")),
        [],
      );
    });

    await check("agent-cannot-send-its-own-folders", async () => {
      const { failed, text } = await call("get_file", { file: "plan" }, { [ONEDRIVE_FOLDERS_HEADER]: "/" });
      assert.equal(failed, true);
      assert.match(text, /has not chosen OneDrive folders/u);
      choose("/Docs");
      const narrowed = await call("get_file", { file: "docs2file" }, { [ONEDRIVE_FOLDERS_HEADER]: "/" });
      assert.equal(narrowed.failed, true);
    });

    await check("allowed-folders", async () => {
      choose("/docs", "/Gone");
      const { folders } = await answer(foldersSchema, "list_allowed_folders");
      assert.deepEqual(folders, [
        { path: "/Docs", available: true },
        { path: "/Gone", available: false },
      ]);
      choose("/Gone");
      await refused("search_files", { query: "plan" }, /none of the folders/u);
    });

    await check("folder-pages", async () => {
      choose("/Docs");
      const first = await answer(listSchema, "list_folder", { folder: "/Docs", top: 4 });
      assert.equal(first.items.length, 4);
      const second = await answer(listSchema, "list_folder", {
        folder: "/Docs",
        top: 50,
        pageToken: first.nextPageToken,
      });
      assert.equal(second.nextPageToken, null);
      assert.equal(second.hiddenItems, 1);
      const all = names([...first.items, ...second.items]);
      assert.equal(new Set(all).size, 10);
      assert.ok(!all.includes("Shared"));
      assert.equal(first.items.find(({ name }) => name === "Costs.xlsx")?.path, "/Docs/Costs.xlsx");
      assert.equal(first.items[0]?.link, "https://onedrive.example.com/plan");
      await refused("list_folder", { folder: "/Docs/Plan.docx" }, /This is a file/u);
    });

    await check("files-outside-the-folders-stay-closed", async () => {
      const outside = ["docs2", "docs2file", "privatefile", "otherplan", "link", "root", "/", "/Docs2/Plan secret.txt"];
      const texts = new Set<string>();
      for (const file of [...outside, "/Docs/../Private/Plan salary.txt", "missing"])
        texts.add(await refused("get_file", { file }, /have no file or folder/u));
      assert.equal(texts.size, 1);
      const before = downloads.length;
      for (const file of outside) await refused("read_file", { file }, /have no file or folder/u);
      for (const folder of ["/", "/Docs2", "private", "link"])
        await refused("list_folder", { folder }, /have no file or folder/u);
      await refused("search_files", { query: "plan", folder: "/Private" }, /have no file or folder/u);
      assert.equal(downloads.length, before);
    });

    await check("search-keeps-only-allowed-files", async () => {
      const plans = await answer(searchSchema, "search_files", { query: "plan" });
      assert.deepEqual(names(plans.results), ["Plan notes.md", "Plan.docx"]);
      const costs = await answer(searchSchema, "search_files", { query: "costs" });
      assert.equal(costs.results[0]?.path, "/Docs/Costs.xlsx");
      const team = await answer(searchSchema, "search_files", { query: "plan", folder: "/Docs/Team" });
      assert.deepEqual(names(team.results), ["Plan notes.md"]);
      const one = await answer(searchSchema, "search_files", { query: "plan", top: 1 });
      assert.equal(one.results.length, 1);
      assert.equal(one.moreResults, true);
      const quoted = await answer(searchSchema, "search_files", { query: "o'neil" });
      assert.deepEqual(quoted.results, []);
    });

    await check("a-change-of-folders-applies-to-the-next-call", async () => {
      assert.equal((await answer(fileSchema, "get_file", { file: "plan" })).file.name, "Plan.docx");
      choose("/Docs/Team");
      await refused("get_file", { file: "plan" }, /have no file or folder/u);
      assert.equal((await answer(fileSchema, "get_file", { file: "deep" })).file.path, "/Docs/Team/Plan notes.md");
      choose();
      await refused("get_file", { file: "deep" }, /has not chosen OneDrive folders/u);
    });

    await check("special-characters-in-folder-names", async () => {
      choose("/Área, 100% #1");
      const listed = await answer(listSchema, "list_folder", { folder: "/Área, 100% #1" });
      assert.deepEqual(names(listed.items), ["Über plan.txt"]);
      const read = await answer(textSchema, "read_file", { file: "/Área, 100% #1/Über plan.txt" });
      assert.equal(read.text, "special");
      await refused("get_file", { file: "plan" }, /have no file or folder/u);
    });

    await check("whole-onedrive", async () => {
      choose("/");
      assert.equal((await answer(fileSchema, "get_file", { file: "docs2file" })).file.path, "/Docs2/Plan secret.txt");
      const found = await answer(searchSchema, "search_files", { query: "plan" });
      assert.ok(names(found.results).includes("Plan salary.txt"));
      assert.ok(!names(found.results).includes("Plan other.txt"));
      await refused("read_file", { file: "otherplan" }, /have no file or folder/u);
      await refused("list_folder", { folder: "link" }, /have no file or folder/u);
    });

    await check("documents", async () => {
      choose("/Docs");
      const text = async (file: string) => (await answer(textSchema, "read_file", { file })).text;
      assert.equal(await text("/Docs/Plan.docx"), "Launch plan & budget\nOwner:\tAlex");
      assert.match(await text("costs"), /A1: Rent\tB1: 42/u);
      assert.match(await text("deck"), /slide 1 ---\nFirst/u);
      assert.match(await text("brief"), /Brief for the launch/u);
      await refused("read_file", { file: "photo" }, /cannot read.+https:\/\/onedrive\.example\.com\/photo/u);
      await refused("read_file", { file: "large" }, /larger than 25 MB.+https:\/\/onedrive\.example\.com\/large/u);
      await refused("read_file", { file: "broken" }, /could not read the text/u);
      await refused("read_file", { file: "sub" }, /This is a folder/u);
      assert.ok(!downloads.some(({ url }) => url.includes("/large")));
    });

    await check("long-text-in-parts", async () => {
      let whole = "";
      let offset: number | null = 0;
      let parts = 0;
      while (offset !== null) {
        const part: z.infer<typeof textSchema> = await answer(textSchema, "read_file", { file: "long", offset });
        whole += part.text;
        offset = part.nextOffset;
        parts += 1;
      }
      assert.equal(whole, longText);
      assert.ok(parts > 1);
      await refused("read_file", { file: "long", offset: longText.length }, /has only/u);
      await refused("read_file", { file: "long", firstPage: 2 }, /Only PDF files have pages/u);
    });

    await check("the-token-stays-with-microsoft-graph", async () => {
      assert.ok(downloads.length > 0);
      assert.ok(downloads.every(({ authorization }) => authorization === null));
      const before = downloads.length;
      await refused("read_file", { file: "plainhttp" }, /Could not download/u);
      assert.equal(downloads.length, before);
      assert.ok(graphRequests.every(({ authorization }) => authorization === "Bearer ms-access"));
      assert.deepEqual([...new Set(graphRequests.map(({ method }) => method))], ["GET"]);
    });
  } finally {
    globalThis.fetch = realFetch;
    await Effect.runPromise(proxy.close());
    await Effect.runPromise(oauth.close());
  }
}

await runLocalChecks();
await runProxyChecks();

await mkdir(OUT, { recursive: true });
await writeFile(resolve(OUT, "report.json"), `${JSON.stringify({ ok: true, checks: report }, null, 2)}\n`);
process.stdout.write(`onedrive-mcp-e2e: ${report.length} checks passed\n`);
