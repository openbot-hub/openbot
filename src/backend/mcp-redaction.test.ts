import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { McpServerConfig } from "@openbot/contracts/ipc";
import { redactText, registerSecretValue } from "@openbot/logging";
import { Effect } from "effect";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { McpHandoffLog } from "./mcp-handoff-log";
import {
  mcpModelTextValues,
  mcpSecretValues,
  mcpShownInPaths,
  mcpValueNames,
  redactMcpModelText,
  redactMcpRecord,
  redactMcpValues,
} from "./mcp-redaction";
import { piCustomEndpointSecrets } from "./pi-custom-endpoints";
import { createPiMcpExtension } from "./pi-mcp";

describe("redactMcpModelText", () => {
  it("masks a known key format and a value of the agent's apps", () => {
    expect(redactMcpModelText("Key sk-ant-api03-abcdefghijkl, header magpie-token-77", ["magpie-token-77"])).toBe(
      "Key [redacted], header •••",
    );
  });

  it("keeps a word around a saved value, and the full rule stays for logs and tool output", () => {
    registerSecretValue("pazq", { allowShort: true });
    expect(redactMcpModelText("Let me bypazq it. The code is pazq.", [])).toBe(
      "Let me bypazq it. The code is [redacted].",
    );
    expect(redactText("Let me bypazq it.")).toBe("Let me [redacted] it.");
    expect(redactMcpRecord({ output: "bypazq" }, [])).toEqual({ output: "[redacted]" });
  });

  it("keeps a domain or word that holds an app value and masks the value as a whole token (#31807)", () => {
    const config: McpServerConfig = {
      id: "shop",
      name: "Shop",
      transport: "http",
      enabled: true,
      command: "",
      args: [],
      env: [],
      envPassthrough: [],
      workingDirectory: "",
      url: "https://mcp.example/mcp?mystore",
      headers: [],
    };
    const values = mcpModelTextValues([config]);
    expect(values).toEqual(["mystore"]);
    expect(redactMcpModelText("Stores: https://mystore.sa, https://www.mystore.com, shop-mystore.com.", values)).toBe(
      "Stores: https://mystore.sa, https://www.mystore.com, shop-mystore.com.",
    );
    expect(redactMcpModelText("The label is mystore. Use `mystore` or https://mcp.example/mcp?mystore", values)).toBe(
      "The label is •••. Use `•••` or https://mcp.example/mcp?•••",
    );
    expect(redactMcpRecord({ text: "https://mystore.sa" }, mcpSecretValues([config]))).toEqual({
      text: "https://•••.sa",
    });
  });

  it("masks a whole app value when a longer app value starts at the same place", () => {
    expect(redactMcpModelText("abcd efghi and xabcd efgh", ["abcd", "abcd efgh"])).toBe("••• efghi and xabcd efgh");
  });

  it("ends the reply mask when an app value that starts with an emoji is inside a word", () => {
    expect(redactMcpModelText("x🔑abcd and 🔑abcd", ["🔑abcd"])).toBe("x🔑abcd and •••");
  });
});

describe("app values in local file paths (#26939)", () => {
  const app = (env: McpServerConfig["env"], url = ""): McpServerConfig => ({
    id: "notes",
    name: "Notes",
    transport: url ? "http" : "stdio",
    enabled: true,
    command: "npx",
    args: [],
    env,
    envPassthrough: [],
    workingDirectory: "",
    url,
    headers: [],
  });
  const plain = (...values: string[]) => app(values.map((value, index) => ({ key: `SETTING_${index}`, value })));
  const reply = (text: string, ...configs: McpServerConfig[]) =>
    redactMcpModelText(text, mcpModelTextValues(configs), mcpShownInPaths(mcpValueNames(configs)));

  it("keeps a full folder or file name in each form of a local path", () => {
    for (const text of [
      "[note](D:\\Projects\\Contoso2026\\plan.md)",
      "[note](<D:/Projects/Contoso2026/My plan.md>)",
      "[D:\\Contoso2026\\plan.md](D:\\Contoso2026\\plan.md)",
      "[note](D:\\My files\\Projects (2025)\\Contoso2026\\plan.md)",
      "Open `D:\\My files\\Contoso2026\\plan.md` now",
      "Saved in D:\\Projects\\Contoso2026.",
      "[note](/Users/Contoso2026/AGENTS.md) and ~/Contoso2026/a.md",
      "[note](file:///D:/Projects/Contoso2026/plan.md)",
      "\\\\server\\share\\Contoso2026\\plan.md",
      "| D:\\Contoso2026 |\n**/home/dev/Contoso2026**",
      "`D:\\My - files\\Contoso2026\\a.md` and `/home/dev/My docs v1.2 final/Contoso2026/a.md:12`",
      "保存到：/home/dev/Contoso2026/a.md，已完成。D:\\Contoso2026\\a.md",
    ])
      expect(reply(text, plain("Contoso2026"))).toBe(text);
  });

  it("keeps an app value that is the start of the path", () => {
    expect(reply("[a](D:\\Notes\\a.md) in D:\\Notes", plain("D:\\Notes"))).toBe("[a](D:\\Notes\\a.md) in D:\\Notes");
    expect(reply("[a](/Users/anna/vault/n.md)", plain("/Users/anna/vault", "anna"))).toBe(
      "[a](/Users/anna/vault/n.md)",
    );
  });

  it("keeps a file name before a line number", () => {
    for (const text of ["[a](/home/dev/plan.md:12)", "[a](/home/dev/plan.md#L12-L20)", "`/home/dev/plan.md:12:4`"])
      expect(reply(text, plain("plan.md"))).toBe(text);
  });

  it("masks the same value alone, in a web address, in a relative path and in a command", () => {
    const pin = plain("1234567");
    for (const [text, masked] of [
      ["The PIN is 1234567.", "The PIN is •••."],
      ["See D:\\Notes and 1234567", "See D:\\Notes and •••"],
      ["https://example.com/home/1234567/a", "https://example.com/home/•••/a"],
      ["[a](https://example.com/home/1234567)", "[a](https://example.com/home/•••)"],
      ["example.com/home/1234567", "example.com/home/•••"],
      ["host:/home/1234567 and ?dir=/home/1234567", "host:/home/••• and ?dir=/home/•••"],
      ["POST /hooks/1234567 or files/1234567/a.md", "POST /hooks/••• or files/•••/a.md"],
      ["`/usr/bin/unlock 1234567`", "`/usr/bin/unlock •••`"],
      ["`/home/dev/run.sh x/1234567/y`", "`/home/dev/run.sh x/•••/y`"],
      ["`/home/dev/run --pin x/1234567/y`", "`/home/dev/run --pin x/•••/y`"],
      ["`/home/dev/run x/1234567/y`", "`/home/dev/run x/•••/y`"],
      ["`/home/dev/run curl /1234567/a.md`", "`/home/dev/run curl /•••/a.md`"],
      ["`/home/dev/run https://e.com/1234567/a.md`", "`/home/dev/run https://e.com/•••/a.md`"],
      ["[a](/home/dev/run https://e.com/1234567)", "[a](/home/dev/run https://e.com/•••)"],
      ["[a](<D:\\x https://e.com/1234567>)", "[a](<D:\\x https://e.com/•••>)"],
      ["[a](D:\\Notes 1234567", "[a](D:\\Notes •••"],
      ["`D:\\Notes x\\1234567\\y", "`D:\\Notes x\\•••\\y"],
      ["D:\\code 1234567\\a.md", "D:\\code •••\\a.md"],
      ["`D:\\code 1234567\\a.md`", "`D:\\code •••\\a.md`"],
    ] as const)
      expect(reply(text, pin)).toBe(masked);
  });

  it("masks a secret value, a saved secret and a known key format in a path", () => {
    registerSecretValue("Harbor-7731");
    const text = "[a](D:\\Contoso2026\\a.md)";
    const secret = app([{ key: "NOTES_TOKEN", value: "Contoso2026" }]);
    expect(reply(text, secret)).toBe("[a](D:\\•••\\a.md)");
    expect(reply(text, plain("Contoso2026"), secret)).toBe("[a](D:\\•••\\a.md)");
    expect(reply(text, plain("Contoso2026"), app([], "https://mcp.example/mcp?Contoso2026"))).toBe(
      "[a](D:\\•••\\a.md)",
    );
    expect(reply("[a](D:\\Harbor-7731\\a.md)", plain("Harbor-7731"))).toBe("[a](D:\\[redacted]\\a.md)");
    expect(reply("D:\\sk-ant-api03-abcdefghijkl\\a.md", plain("sk-ant-api03-abcdefghijkl"))).toBe(
      "D:\\[redacted]\\a.md",
    );
  });

  it("masks a value that an app address has as a query parameter", () => {
    const reads = (folder: string, query: string) =>
      reply(`[a](D:\\${folder}\\a.md)`, plain(folder), app([], `https://mcp.example/mcp?${query}`));
    expect(reads("Contoso2026", "token=Contoso2026&mode=read")).toBe("[a](D:\\•••\\a.md)");
    expect(reads("Contoso 2026", "mode=read&token=Contoso%202026")).toBe("[a](D:\\•••\\a.md)");
    expect(reads("Contoso2026", "mode=read")).toBe("[a](D:\\Contoso2026\\a.md)");
  });

  it("masks a secret folder inside a longer plain value", () => {
    const secret = app([{ key: "NOTES_TOKEN", value: "anna" }]);
    expect(reply("/Users/anna/vault/n.md", plain("/Users/anna/vault"), secret)).toBe("/Users/•••/vault/n.md");
  });

  it("masks a value that the handoff log has as a secret, also after the app changes", () => {
    const handoff = new McpHandoffLog();
    const shown = () => mcpShownInPaths(mcpValueNames([plain("Contoso2026")]), handoff.valueNames());
    handoff.record([plain("Contoso2026", "OldFolder")]);
    expect([...shown()]).toEqual(["Contoso2026", "OldFolder"]);
    handoff.recordSecret("OldFolder");
    handoff.record([app([{ key: "NOTES_TOKEN", value: "Contoso2026" }])]);
    expect([...shown()]).toEqual([]);
  });

  it("still masks the path in logs and tool output", () => {
    const text = "[a](D:\\Contoso2026\\a.md)";
    const values = mcpSecretValues([plain("Contoso2026")]);
    expect(redactMcpRecord({ text }, values)).toEqual({ text: "[a](D:\\•••\\a.md)" });
    expect(redactMcpValues(text, values)).toBe("[a](D:\\•••\\a.md)");
  });

  it("reads a long reply with many unclosed links in a short time", () => {
    const text = `${"[a](D:\\x `D:\\y ".repeat(20_000)}D:\\Contoso2026\\a.md`;
    expect(reply(text, plain("Contoso2026"))).toBe(text);
  });
});

describe("redactMcpRecord", () => {
  it("keeps JSON literals and setting words when a known value is `true` or `null`", () => {
    const record = { path: "README.md", enabled: true, note: null, label: "true story", flag: "QA_READY=TRUE" };
    expect(redactMcpRecord(record, ["true", "null", "TRUE", "false"])).toEqual({
      path: "README.md",
      enabled: true,
      note: null,
      label: "true story",
      flag: "QA_READY=TRUE",
    });
  });

  it("still masks a known value next to a setting word", () => {
    expect(redactMcpRecord({ line: "PIN=hunter22 DEBUG=true" }, ["true", "hunter22"])).toEqual({
      line: "PIN=••• DEBUG=true",
    });
  });

  it("masks a number that holds a known value", () => {
    expect(redactMcpRecord({ pin: 48291375, count: 3 }, ["48291375"])).toEqual({ pin: "•••", count: 3 });
  });

  it("redacts a secret key before a known value changes its name", () => {
    const record = { refresh_token: "abc123def456", mode: "token auth" };
    expect(redactMcpRecord(record, ["token"])).toEqual({ "refresh_•••": "[redacted]", mode: "••• auth" });
  });

  it("redacts the whole token around a registered secret", () => {
    registerSecretValue("abcd1234efgh");
    const redacted = JSON.stringify(redactMcpRecord({ output: "abcd1234efgh.sig_part-xyz" }, ["abcd1234efgh"]));
    expect(redacted).not.toContain("abcd1234efgh");
    expect(redacted).not.toContain("sig_part");
  });

  it("keeps an email address and still redacts secrets", () => {
    const record = { item: { type: "agentMessage", text: "Sign in as admin@example.com. password=hunter2" } };
    expect(redactMcpRecord(record, [])).toEqual({
      item: { type: "agentMessage", text: "Sign in as admin@example.com. password=[redacted]" },
    });
  });

  it("keeps the custom provider's name and still masks its other values", () => {
    const values = piCustomEndpointSecrets([
      {
        id: "magpie",
        name: "Magpie",
        baseUrl: "http://127.0.0.1:8080/v1",
        apiKey: "magpie",
        headers: [
          { name: "X-Provider", value: "MAGPIE" },
          { name: "X-Gateway-Token", value: "mg-7Kq2x" },
        ],
        models: [{ id: "auto", name: "auto" }],
      },
    ]);
    const record = { item: { type: "agentMessage", text: "Provider `magpie` (Magpie), token mg-7Kq2x" } };
    expect(redactMcpRecord(record, values)).toEqual({
      item: { type: "agentMessage", text: "Provider `magpie` (Magpie), token •••" },
    });
  });

  it("keeps the values of public custom provider headers and masks the others", () => {
    const values = piCustomEndpointSecrets([
      {
        id: "studio",
        name: "Studio",
        baseUrl: "http://127.0.0.1:8080/v1",
        apiKey: "studio-key-5e6f7a8b9c",
        headers: [
          { name: "Content-Type", value: "application/json" },
          { name: "X-Title", value: "OpenBotStudio" },
          { name: "HTTP-Referer", value: "https://studio.example.test/app" },
          { name: "X-Portkey-Provider", value: "anthropic" },
          { name: "X-Tenant-Token", value: "tenant-c93e18f2a7" },
        ],
        models: [{ id: "auto", name: "auto" }],
      },
    ]);
    const text =
      "App OpenBotStudio from https://studio.example.test/app sends application/json to anthropic. Tenant tenant-c93e18f2a7";
    expect(redactMcpRecord({ item: { type: "agentMessage", text } }, values)).toEqual({
      item: {
        type: "agentMessage",
        text: "App OpenBotStudio from https://studio.example.test/app sends application/json to anthropic. Tenant •••",
      },
    });
  });

  it("keeps a long html answer with many CSS rules whole (#9778)", () => {
    const rules = Array.from({ length: 40 }, (_, index) => `.card-${index}{display:flex;color:#fff}`);
    const jsx = "{items.map((item) => <li key={item.id}>{item.name}</li>)}";
    const text = ["```html", '<div class="digest">', "<style>", ...rules, "</style>", jsx, "</div>", "```"].join("\n");
    expect(redactMcpRecord({ item: { type: "agentMessage", text } }, [])).toEqual({
      item: { type: "agentMessage", text },
    });
  });

  it("still redacts secrets after many brace runs in an answer", () => {
    const rules = Array.from({ length: 20 }, (_, index) => `.card-${index}{color:#fff}`).join("\n");
    const record = (tail: string) => ({ item: { type: "agentMessage", text: `${rules}\n${tail}` } });
    const keyed = JSON.stringify(redactMcpRecord(record("key sk-ant-abcdefghijklmnop"), []));
    expect(keyed).not.toContain("sk-ant-abcdefghijklmnop");
    expect(keyed).toContain(".card-19{color:#fff}");
    const named = JSON.stringify(redactMcpRecord(record('{"name":"api_key","value":"plain-value-1"}'), []));
    expect(named).not.toContain("plain-value-1");
    for (const tail of ['"tokens": {\n  "prod": "plain-value-2"\n}', "tokens = {'prod': 'plain-value-2'}"])
      expect(JSON.stringify(redactMcpRecord(record(tail), []))).not.toContain("plain-value-2");
  });
});

describe("mcpSecretValues", () => {
  const home = "/Users/smoke-home";
  const originalHome = process.env.HOME;
  beforeEach(() => {
    process.env.HOME = home;
  });
  afterEach(() => {
    if (originalHome === undefined) delete process.env.HOME;
    else process.env.HOME = originalHome;
  });

  const server: McpServerConfig = {
    id: "computer-use",
    name: "computer-use",
    transport: "stdio",
    enabled: true,
    command: "cua-driver",
    args: [],
    env: [
      { key: "API_TOKEN", value: "tok_9f8e7d6c5b4a" },
      { key: "USERNAME", value: "svc-login-7f3k" },
      { key: "home", value: home },
    ],
    envPassthrough: ["HOME"],
    workingDirectory: "",
    url: "",
    headers: [{ key: "X-Api-Key", value: "header-value" }],
  };

  it("leaves this computer's home folder unmasked", () => {
    const values = mcpSecretValues([server]);
    expect(values).toEqual([
      "tok_9f8e7d6c5b4a",
      "svc-login-7f3k",
      ...(process.platform === "win32" ? [] : [home]),
      "header-value",
    ]);
    const text = `Wrote ${home}/OpenBot/Shared/demo/report.md with tok_9f8e7d6c5b4a`;
    expect(redactMcpRecord({ text }, mcpSecretValues([{ ...server, env: server.env.slice(0, 1) }]))).toEqual({
      text: `Wrote ${home}/OpenBot/Shared/demo/report.md with •••`,
    });
  });

  it("gives Pi each value but only the credentials as secrets", async () => {
    const directory = await mkdtemp(join(tmpdir(), "openbot-pi-mcp-test-"));
    try {
      const local = {
        servers: [],
        setThreadId: () => {},
        reached: () => false,
        dropped: () => false,
        unlistedSince: () => false,
        listedWithin: () => false,
        calledSince: () => false,
        renew: () => [],
        trace: () => ({
          port: null,
          connections: 0,
          connectionsWithoutRequest: 0,
          closedWithoutRequest: 0,
          refusedWithoutHeader: 0,
          refusedNotBearer: 0,
          refusedWrongToken: 0,
          servers: [],
        }),
        close: () => {},
      };
      const extension = await Effect.runPromise(
        createPiMcpExtension(
          {
            computer: {
              type: "stdio",
              command: "cua-driver",
              args: [],
              env: { HOME: home, USERNAME: "svc-login-7f3k" },
            },
          },
          local,
          directory,
        ),
      );
      expect(extension.secrets).toEqual(["svc-login-7f3k"]);
      expect(extension.environment).toMatchObject({
        OPENBOT_PI_MCP_VALUE_0: home,
        OPENBOT_PI_MCP_VALUE_1: "svc-login-7f3k",
      });
      await Effect.runPromise(extension.close());
    } finally {
      await rm(directory, { recursive: true, force: true });
    }
  });
});

describe("mcpModelTextValues", () => {
  const link = "https://n8n.example.org/webhook/form-intake/3f9c2a7e1b4d4e8fa0c6";
  const n8n = (env: McpServerConfig["env"], headers: McpServerConfig["headers"] = []): McpServerConfig => ({
    id: "n8n",
    name: "n8n",
    transport: "stdio",
    enabled: true,
    command: "npx",
    args: ["-y", "n8n-mcp"],
    env,
    envPassthrough: [],
    workingDirectory: "",
    url: "",
    headers,
  });
  const reply = (configs: McpServerConfig[]) =>
    redactMcpModelText(`Open ${link} or [the form](${link}).`, mcpModelTextValues(configs));

  it("keeps a link to a saved server address in a reply", () => {
    for (const value of ["https://n8n.example.org/", "https://n8n.example.org"]) {
      const configs = [n8n([{ key: "N8N_API_URL", value }])];
      expect(reply(configs)).toBe(`Open ${link} or [the form](${link}).`);
      expect(JSON.stringify(redactMcpRecord({ text: link }, mcpSecretValues(configs)))).not.toContain(
        "n8n.example.org",
      );
    }
  });

  it("masks a saved address that holds a path, a query, a fragment or a password", () => {
    for (const value of [
      "https://n8n.example.org/webhook",
      "https://n8n.example.org/?key=s3cr3t-value",
      "https://n8n.example.org/#s3cr3t-value",
      "https://user:s3cr3t-value@n8n.example.org/",
      "https://N8N.example.org/",
      "ftp://n8n.example.org/",
    ]) {
      expect(mcpModelTextValues([n8n([{ key: "N8N_API_URL", value }])])).toEqual([value]);
    }
  });

  it("keeps a saved server address that is also a query parameter", () => {
    const value = "https://n8n.example.org";
    const server: McpServerConfig = { ...n8n([]), transport: "http", url: `https://mcp.example/mcp?server=${value}` };
    expect(mcpModelTextValues([n8n([{ key: "N8N_API_URL", value }]), server])).toEqual([`server=${value}`]);
  });

  it("masks a server address under a secret name, also when another app saves it under a plain name", () => {
    const value = "https://n8n.example.org/";
    expect(mcpModelTextValues([n8n([{ key: "N8N_API_TOKEN", value }])])).toEqual([value]);
    expect(mcpModelTextValues([n8n([], [{ key: "Authorization", value }])])).toEqual([value]);
    expect(mcpModelTextValues([n8n([{ key: "N8N_API_URL", value }]), n8n([{ key: "N8N_API_KEY", value }])])).toEqual([
      value,
    ]);
  });

  it("keeps the other values of the app masked in a reply", () => {
    const configs = [
      n8n([
        { key: "N8N_API_URL", value: "https://n8n.example.org/" },
        { key: "N8N_API_KEY", value: "eyJhbGciOiJIUzI1NiJ9.abc.def" },
        { key: "MCP_MODE", value: "stdio" },
      ]),
    ];
    expect(mcpModelTextValues(configs)).toEqual(["eyJhbGciOiJIUzI1NiJ9.abc.def", "stdio"]);
  });

  it("keeps the handoff log and its tokens masked", () => {
    const value = "https://n8n.example.org/";
    const handoff = new McpHandoffLog();
    handoff.record([n8n([{ key: "N8N_API_URL", value }])]);
    expect(handoff.values()).toEqual([value]);
    expect(handoff.modelTextValues()).toEqual([]);
    handoff.recordSecret(value);
    expect(handoff.modelTextValues()).toEqual([value]);
  });
});
