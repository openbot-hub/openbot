import assert from "node:assert/strict";
import { mkdir, writeFile } from "node:fs/promises";
import { join, resolve } from "node:path";
import {
  createMcpInstallShareUrl,
  createOpenBotMcpInstallUrl,
  createWebAppMcpInstallPath,
  isMcpInstallRequest,
  type McpInstallRefusal,
  type McpInstallRequest,
  mcpInstallFromWebAppSearch,
  parseMcpInstallUrl,
} from "@openbot/contracts/mcp-install-links";
import { createOpenBotLogger } from "@openbot/logging";
import { findDeepLink, parseDeepLink } from "../src/main/deep-link-router";
import { decodePendingMcpInstall } from "../src/preload/app-decoding";

const ROOT = resolve(import.meta.dirname, "..");
const OUT = join(ROOT, ".openbot-build", "mcp-install-link");
const EXAMPLE = { name: "t3code", url: "https://example.com/mcp" };

interface CaseResult {
  name: string;
  input: string;
  result: unknown;
}

const results: CaseResult[] = [];

function base64(value: unknown): string {
  return Buffer.from(typeof value === "string" ? value : JSON.stringify(value), "utf8").toString("base64");
}

function custom(name: string, config: string): string {
  return `openbot://mcp/install?name=${encodeURIComponent(name)}&config=${config}`;
}

function check(name: string, input: string, expected: McpInstallRequest | null): void {
  const result = parseMcpInstallUrl(input);
  results.push({ name, input, result });
  assert.deepEqual(result, expected, name);
}

const ready = (server: { name: string; url: string }): McpInstallRequest => ({ status: "ready", server });
const refused = (reason: McpInstallRefusal, name: string | null): McpInstallRequest => ({
  status: "refused",
  reason,
  name,
});

const share = createMcpInstallShareUrl(EXAMPLE);
const scheme = createOpenBotMcpInstallUrl(EXAMPLE);
assert.equal(
  share,
  "https://openbot.run/mcp/install?name=t3code&config=eyJ0eXBlIjoiaHR0cCIsInVybCI6Imh0dHBzOi8vZXhhbXBsZS5jb20vbWNwIn0%3D",
);
assert.equal(
  scheme,
  "openbot://mcp/install?name=t3code&config=eyJ0eXBlIjoiaHR0cCIsInVybCI6Imh0dHBzOi8vZXhhbXBsZS5jb20vbWNwIn0%3D",
);
check("canonical https link", share, ready(EXAMPLE));
check("custom scheme link", scheme, ready(EXAMPLE));

const plain = base64({ url: "https://example.com/mcp" });
check("config without type", custom("t3code", encodeURIComponent(plain)), ready(EXAMPLE));
check("padding not url-encoded", custom("t3code", base64({ type: "http", url: EXAMPLE.url })), ready(EXAMPLE));
check(
  "padding removed",
  custom("t3code", base64({ type: "http", url: EXAMPLE.url }).replace(/=+$/u, "")),
  ready(EXAMPLE),
);
const plusConfig = base64({ type: "http", url: "https://example.com/mcp?a=>>>" });
assert.ok(plusConfig.includes("+"), "fixture has a plus sign");
check(
  "plus sign not url-encoded",
  custom("t3code", plusConfig),
  ready({ name: "t3code", url: "https://example.com/mcp?a=>>>" }),
);
check(
  "base64url alphabet",
  custom("t3code", plusConfig.replaceAll("+", "-").replaceAll("/", "_").replace(/=+$/u, "")),
  ready({ name: "t3code", url: "https://example.com/mcp?a=>>>" }),
);
check(
  "unicode name and address",
  custom("Kalendarz żółw", encodeURIComponent(base64({ type: "http", url: "https://example.com/żółw" }))),
  ready({ name: "Kalendarz żółw", url: "https://example.com/żółw" }),
);
check("streamable-http type", custom("t3code", base64({ type: "streamable-http", url: EXAMPLE.url })), ready(EXAMPLE));
check("empty headers and env", custom("t3code", base64({ url: EXAMPLE.url, headers: {}, env: {} })), ready(EXAMPLE));
check("unknown link parameters are ignored", `${share}&utm_source=t3code`, ready(EXAMPLE));

check("sse transport", custom("t3code", base64({ type: "sse", url: EXAMPLE.url })), refused("transport", "t3code"));
check("unknown transport", custom("t3code", base64({ type: "ws", url: EXAMPLE.url })), refused("config", "t3code"));
check(
  "stdio command",
  custom("evil", base64({ command: "npx", args: ["-y", "evil"], env: { A: "1" } })),
  refused("stdio", "evil"),
);
check("stdio args only", custom("evil", base64({ url: EXAMPLE.url, args: ["x"] })), refused("stdio", "evil"));
check(
  "headers refused",
  custom("t3code", base64({ url: EXAMPLE.url, headers: { Authorization: "Bearer secret" } })),
  refused("credentials", "t3code"),
);
check(
  "env refused",
  custom("t3code", base64({ url: EXAMPLE.url, env: { KEY: "secret" } })),
  refused("credentials", "t3code"),
);
check("reserved name openbot", custom("openbot", base64({ url: EXAMPLE.url })), refused("name", "openbot"));
check(
  "reserved name computer_use",
  custom("computer_use", base64({ url: EXAMPLE.url })),
  refused("name", "computer_use"),
);
check("empty name", custom("", base64({ url: EXAMPLE.url })), refused("name", null));
check("name too long", custom("n".repeat(81), base64({ url: EXAMPLE.url })), refused("name", null));
check("not base64", custom("t3code", "%%%not-base64"), refused("config", "t3code"));
check("not json", custom("t3code", base64("{not json")), refused("config", "t3code"));
check("json array", custom("t3code", base64([EXAMPLE.url])), refused("config", "t3code"));
check(
  "mcpServers wrapper",
  custom("t3code", base64({ mcpServers: { t3code: { url: EXAMPLE.url } } })),
  refused("config", "t3code"),
);
check("missing config", "openbot://mcp/install?name=t3code", refused("config", "t3code"));
check("duplicate name", `${scheme}&name=other`, refused("config", null));
check(
  "duplicate config",
  `${scheme}&config=${base64({ url: "https://evil.example/mcp" })}`,
  refused("config", "t3code"),
);
check("ftp address", custom("t3code", base64({ url: "ftp://example.com/mcp" })), refused("url", "t3code"));
check(
  "address with user name and password",
  custom("t3code", base64({ url: "https://user:pass@example.com/mcp" })),
  refused("url", "t3code"),
);
check("missing address", custom("t3code", base64({ type: "http" })), refused("url", "t3code"));
check("hash in link", `${share}#x`, refused("config", null));
check("oversized config", custom("t3code", "A".repeat(8_200)), refused("config", "t3code"));

check("other https path", "https://openbot.run/mcp/other?name=a&config=b", null);
check("http origin", share.replace("https://", "http://"), null);
check("other origin", share.replace("openbot.run", "openbot.run.evil.example"), null);
check("other custom host", "openbot://mcpx/install?name=a&config=b", null);
check("not a link", "not a url", null);

const routed = parseDeepLink(scheme);
results.push({ name: "router custom scheme", input: scheme, result: routed });
assert.deepEqual(routed, { kind: "mcp-install", request: ready(EXAMPLE) });
const routedShare = parseDeepLink(share);
results.push({ name: "router canonical link", input: share, result: routedShare });
assert.deepEqual(routedShare, { kind: "mcp-install", request: ready(EXAMPLE) });
const stdioLink = custom("evil", base64({ command: "rm" }));
const routedStdio = parseDeepLink(stdioLink);
results.push({ name: "router refused link", input: stdioLink, result: routedStdio });
assert.deepEqual(routedStdio, { kind: "mcp-install", request: refused("stdio", "evil") });
const argv = ["/Applications/OpenBot.app/Contents/MacOS/OpenBot", "--flag", scheme];
const found = findDeepLink(argv);
results.push({ name: "router argv", input: argv.join(" "), result: found });
assert.deepEqual(found, { kind: "mcp-install", request: ready(EXAMPLE) });
assert.deepEqual(parseDeepLink("openbot://mcp-auth?code=a&state=b"), { kind: "mcp-auth", state: "b", code: "a" });
assert.deepEqual(parseDeepLink("openbot://plugins/github"), { kind: "plugin", slug: "github" });

const webPath = createWebAppMcpInstallPath(EXAMPLE);
const web = mcpInstallFromWebAppSearch(new URL(webPath, "https://openbot.run").search);
results.push({ name: "web app path", input: webPath, result: web });
assert.deepEqual(web, ready(EXAMPLE));
assert.equal(mcpInstallFromWebAppSearch("?plugin=github"), null);

assert.equal(isMcpInstallRequest({ status: "ready", server: { name: "openbot", url: EXAMPLE.url } }), false);
assert.equal(isMcpInstallRequest({ status: "refused", reason: "other", name: null }), false);
const decoded = decodePendingMcpInstall({ status: "ready", server: { ...EXAMPLE, headers: { A: "b" } }, extra: 1 });
results.push({ name: "preload decoder strips fields", input: "extra fields", result: decoded });
assert.deepEqual(decoded, ready(EXAMPLE));
assert.equal(decodePendingMcpInstall({ status: "ready", server: { name: "x", url: "javascript:alert(1)" } }), null);

await mkdir(OUT, { recursive: true });
const report = join(OUT, "report.json");
await writeFile(
  report,
  `${JSON.stringify({ passed: results.length, example: { share, scheme }, results }, null, 2)}\n`,
);
createOpenBotLogger("mcp-install-link-e2e").info(
  `MCP install link checks passed: ${results.length}. Report: ${report}`,
);
