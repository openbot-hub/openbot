import { randomBytes } from "node:crypto";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { redactText } from "@openbot/logging";
import { Effect } from "effect";
import { describe, expect, it } from "vitest";
import { McpOAuthStore } from "./mcp-oauth-store";

const cipher = {
  canPersist: () => true,
  encrypt: (value: string) => Buffer.from(value, "utf8").reverse(),
  decrypt: (value: Buffer) => Buffer.from(value).reverse().toString("utf8"),
};

describe("MCP secret redaction", () => {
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
});
