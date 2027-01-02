import { randomBytes } from "node:crypto";
import { mkdtemp, rm } from "node:fs/promises";
import { IncomingMessage, ServerResponse } from "node:http";
import { Socket } from "node:net";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { MASKED_MCP_SECRET, type McpServerConfig, type TeamMemberSummary } from "@openbot/contracts/ipc";
import { MCP_MEMBER_ACCESS_CAPABILITY } from "@openbot/contracts/team-protocol/current";
import {
  MCP_SIGN_IN_APP_CAPABILITY,
  MCP_SIGN_IN_APP_ROUTES,
} from "@openbot/contracts/team-protocol/mcp-sign-in-app-v1";
import { redactText, replaceSecretValueGroup } from "@openbot/logging";
import { Effect } from "effect";
import { afterEach, describe, expect, it } from "vitest";
import { createRedaction } from "./instance-transfer-service";
import { McpOAuthStore } from "./mcp-oauth-store";
import { HttpError } from "./team-api/http-error";
import { requireMcpAccess, visibleMcpServers } from "./team-api/mcp-member-access";
import { routeMcpSignInApp } from "./team-api/route-mcp-sign-in-app";

const MEMBER: TeamMemberSummary = {
  id: "member-1",
  username: "member",
  email: null,
  name: "Member",
  role: "member",
  createdAt: "2027-01-01T00:00:00.000Z",
  disabled: false,
};

const cipher = {
  canPersist: () => true,
  encrypt: (value: string) => Buffer.from(value, "utf8").reverse(),
  decrypt: (value: Buffer) => Buffer.from(value).reverse().toString("utf8"),
};

afterEach(() => {
  replaceSecretValueGroup("mcp-oauth", []);
});

describe("MCP secret redaction and member access", () => {
  it("registers OAuth access, refresh, ID tokens, and dynamic client secrets on write and reload", async () => {
    const directory = await mkdtemp(join(tmpdir(), "openbot-mcp-oauth-redaction-"));
    const accessToken = `oat_${randomBytes(16).toString("hex")}`;
    const refreshToken = `ort_${randomBytes(16).toString("hex")}`;
    const idToken = `oit_${randomBytes(16).toString("hex")}`;
    const clientSecret = `ocs_${randomBytes(16).toString("hex")}`;
    try {
      const storePath = join(directory, "oauth.json");
      const store = new McpOAuthStore(storePath, cipher);
      expect(await Effect.runPromise(store.load())).toBeNull();
      await Effect.runPromise(
        store.write("https://mcp.example.com/sse", {
          client: {
            client_id: "client-1",
            client_secret: clientSecret,
            redirect_uris: ["http://127.0.0.1:28417/callback"],
          },
          tokens: {
            access_token: accessToken,
            token_type: "Bearer",
            refresh_token: refreshToken,
            id_token: idToken,
          },
        }),
      );
      const reloaded = new McpOAuthStore(storePath, cipher);
      expect(await Effect.runPromise(reloaded.load())).toBeNull();

      const redacted = redactText(`leak ${accessToken} ${refreshToken} ${idToken} ${clientSecret}`);
      for (const secret of [accessToken, refreshToken, idToken, clientSecret]) {
        expect(redacted).not.toContain(secret);
      }
    } finally {
      await rm(directory, { recursive: true, force: true });
    }
  });

  it("bounds mcp-oauth secrets to current and last replaced set per server across rotations, failed saves, and sign-out", async () => {
    const directory = await mkdtemp(join(tmpdir(), "openbot-mcp-oauth-rotate-"));
    const token1 = `oat_rot1_${randomBytes(16).toString("hex")}`;
    const token2 = `oat_rot2_${randomBytes(16).toString("hex")}`;
    const token3 = `oat_rot3_${randomBytes(16).toString("hex")}`;
    const failedToken = `oat_fail_${randomBytes(16).toString("hex")}`;
    let failEncrypt = false;
    const flakyCipher = {
      canPersist: () => true,
      encrypt: (value: string) => {
        if (failEncrypt) throw new Error("Simulated save failure.");
        return cipher.encrypt(value);
      },
      decrypt: cipher.decrypt,
    };
    const resource = "https://mcp.example.com/sse";
    const entry = (accessToken: string) => ({
      tokens: { access_token: accessToken, token_type: "Bearer" },
    });
    try {
      const store = new McpOAuthStore(join(directory, "oauth.json"), flakyCipher);
      expect(await Effect.runPromise(store.load())).toBeNull();

      await Effect.runPromise(store.write(resource, entry(token1)));
      expect(redactText(token1)).toBe("[redacted]");

      await Effect.runPromise(store.write(resource, entry(token2)));
      expect(redactText(token2)).toBe("[redacted]");
      expect(redactText(token1)).toBe("[redacted]");

      await Effect.runPromise(store.write(resource, entry(token3)));
      expect(redactText(token3)).toBe("[redacted]");
      expect(redactText(token2)).toBe("[redacted]");
      expect(redactText(token1)).toBe(token1);

      failEncrypt = true;
      await expect(Effect.runPromise(store.write(resource, entry(failedToken)))).rejects.toThrow();
      failEncrypt = false;
      expect(redactText(token3)).toBe("[redacted]");
      expect(redactText(token2)).toBe("[redacted]");
      expect(redactText(failedToken)).toBe("[redacted]");

      await Effect.runPromise(store.clear(resource));
      expect(redactText(token3)).toBe("[redacted]");
      expect(redactText(token2)).toBe(token2);
    } finally {
      await rm(directory, { recursive: true, force: true });
    }
  });

  it("masks MCP URL credentials, query tokens, and CLI argument secrets for non-admin use members while keeping account fragments", () => {
    const urlPass = `urlpass_${randomBytes(8).toString("hex")}`;
    const querySecret = `qtok_${randomBytes(8).toString("hex")}`;
    const argSecret = `atok_${randomBytes(8).toString("hex")}`;
    const flagSecret = `ftok_${randomBytes(8).toString("hex")}`;
    const accessKey = `acc_${randomBytes(8).toString("hex")}`;
    const authValue = `aut_${randomBytes(8).toString("hex")}`;
    const authFlagValue = `auf_${randomBytes(8).toString("hex")}`;
    const bareKey = `sk-ant-${randomBytes(12).toString("hex")}`;
    const webhookUrl = "https://hooks.example.com/services/T/B/XXXX";
    const serverWithAccount: McpServerConfig = {
      id: "mcp-1",
      name: "Shared MCP",
      transport: "http",
      enabled: true,
      command: "npx",
      args: [
        "-y",
        "server",
        `--api-key=${argSecret}`,
        "--token",
        flagSecret,
        "--webhook-secret",
        webhookUrl,
        "--access-key",
        accessKey,
        "--auth",
        authFlagValue,
        `--auth=${authValue}`,
        `https://user:${urlPass}@mcp.example.com/sse?key=${querySecret}`,
        bareKey,
      ],
      env: [{ key: "API_TOKEN", value: "env-secret-value" }],
      envPassthrough: [],
      workingDirectory: "",
      url: `https://user:${urlPass}@mcp.example.com/sse?api_key=${querySecret}#account-work-1`,
      headers: [{ key: "Authorization", value: "Bearer hdr-secret-value" }],
    };
    const serverWithOtherHash: McpServerConfig = {
      ...serverWithAccount,
      id: "mcp-2",
      url: `https://user:${urlPass}@mcp.example.com/sse?api_key=${querySecret}#secret-frag`,
    };
    const access = requireMcpAccess(MEMBER, new Set([MCP_MEMBER_ACCESS_CAPABILITY]), {
      addedBy: () => false,
      add: () => Effect.void,
      remove: () => Effect.void,
      entries: () => [],
      level: () => "use",
    });

    const [visibleWithAccount, visibleWithoutAccount] = visibleMcpServers(access, [
      serverWithAccount,
      serverWithOtherHash,
    ]);
    expect(visibleWithAccount?.url).toBe("https://mcp.example.com/sse#account-work-1");
    expect(visibleWithoutAccount?.url).toBe("https://mcp.example.com/sse");
    expect(visibleWithAccount?.args).toEqual([
      "-y",
      "server",
      `--api-key=${MASKED_MCP_SECRET}`,
      "--token",
      MASKED_MCP_SECRET,
      "--webhook-secret",
      MASKED_MCP_SECRET,
      "--access-key",
      MASKED_MCP_SECRET,
      "--auth",
      MASKED_MCP_SECRET,
      `--auth=${MASKED_MCP_SECRET}`,
      "https://mcp.example.com/sse",
      "[redacted]",
    ]);
    const serialized = JSON.stringify(visibleWithAccount);
    for (const secret of [
      urlPass,
      querySecret,
      argSecret,
      flagSecret,
      bareKey,
      webhookUrl,
      accessKey,
      authValue,
      authFlagValue,
    ]) {
      expect(serialized).not.toContain(secret);
    }
  });

  it("clears URL values after secret flags and bare tokens while keeping email, git, and scoped package args during instance transfer export", () => {
    const bareKey = `sk-ant-${randomBytes(12).toString("hex")}`;
    const taggedKey = `ghp_${randomBytes(18).toString("hex")}`;
    const redaction = createRedaction();
    const cleaned = redaction.args("mcp-export", [
      "--email",
      "me@example.com",
      "--email=me@example.com",
      "git@github.com:org/repo.git",
      "@scope/pkg@1.2.3-alpha.canary",
      "--webhook-secret",
      "https://hooks.example.com/services/T/B/XXXX",
      "https://user:pass@mcp.example.com/sse?api_key=tok",
      "--api-key=secret-val",
      `--tag=${taggedKey}`,
      bareKey,
    ]);
    expect(cleaned).toEqual([
      "--email",
      "me@example.com",
      "--email=me@example.com",
      "git@github.com:org/repo.git",
      "@scope/pkg@1.2.3-alpha.canary",
      "--webhook-secret",
      "",
      "https://mcp.example.com/sse",
      "--api-key=",
      "--tag=",
      "",
    ]);
    expect(redaction.cleared()).toEqual(["mcp-export"]);
  });

  it("refuses reading sign-in app metadata for an MCP server the member cannot see", async () => {
    const request = new IncomingMessage(new Socket());
    request.method = "POST";
    request.url = MCP_SIGN_IN_APP_ROUTES.get;
    request.push(Buffer.from(JSON.stringify({ mcpServerId: "hidden-server" })));
    request.push(null);
    const context = {
      method: "POST",
      url: new URL(`http://127.0.0.1${MCP_SIGN_IN_APP_ROUTES.get}`),
      protocol: 9,
      capabilities: new Set([MCP_MEMBER_ACCESS_CAPABILITY, MCP_SIGN_IN_APP_CAPABILITY]),
      member: MEMBER,
      token: "session-token",
      sessionId: "session-1",
      sessionExpiresAt: "2027-01-02T00:00:00.000Z",
      fromChrome: null,
      sentMessage: () => undefined,
      agentLevel: () => "none" as const,
      request,
      response: new ServerResponse(request),
      json: () => "handled" as const,
      empty: () => "handled" as const,
    };
    const signIns = {
      app: () => ({ redirectUrl: null, app: null }),
      saveApp: () => Effect.succeed({ redirectUrl: null, app: null }),
      removeApp: () => Effect.succeed({ redirectUrl: null, app: null }),
      start: () => Effect.die("unused"),
      status: () => ({ tabId: null, pageUrl: null, result: null }),
      list: () => [],
      signOut: () => Effect.succeed([]),
      cancel: () => Effect.void,
    };
    const error = await routeMcpSignInApp(
      context,
      signIns,
      { listMcpServers: () => [] },
      {
        addedBy: () => false,
        add: () => Effect.void,
        remove: () => Effect.void,
        entries: () => [],
        level: () => "none",
      },
    ).catch((caught: unknown) => caught);
    expect(error).toBeInstanceOf(HttpError);
    expect(error instanceof HttpError ? error.status : null).toBe(403);
  });
});
