import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { containsSecret, redactBeforeSend, redactText, replaceSecretValueGroup } from "@openbot/logging";
import { Effect } from "effect";
import { afterEach, describe, expect, it } from "vitest";
import { BrowserProfileStore } from "../backend/browser-profiles/browser-profile-store";
import { BrowserProxyStore } from "../backend/browser-profiles/browser-proxy-store";
import { OpenBotDatabase } from "../backend/openbot-database";
import { createBrowserProfileService } from "./browser-profile-service";

const cipher = {
  canPersist: () => true,
  encrypt: (value: string) => Buffer.from(value, "utf8").reverse(),
  decrypt: (value: Buffer) => Buffer.from(value).reverse().toString("utf8"),
};

const browserStub = {
  tabIdsInSession: () => [],
  listTabSessions: () => [],
  close: () => Effect.void,
  proxyFailure: () => null,
  forgetProxyFailure: () => undefined,
  clearTabSession: () => Effect.void,
  releaseProfileProxy: () => Effect.void,
  refreshEveryProfileComputer: () => Effect.void,
};

afterEach(() => {
  replaceSecretValueGroup("browser-proxies", []);
});

describe("browser proxy password redaction", () => {
  it("registers saved proxy passwords with Vault ordinary-word handling on save, reload, and delete", async () => {
    const directory = await mkdtemp(join(tmpdir(), "openbot-browser-proxy-redaction-"));
    const database = new OpenBotDatabase(directory);
    try {
      await Effect.runPromise(database.initialize());
      const store = new BrowserProfileStore(database);
      const proxies = new BrowserProxyStore(database);
      const agents = { listAgents: () => [], updateAgent: () => Effect.die("unused") };
      const service = createBrowserProfileService({ store, proxies, cipher, agents, browser: browserStub });

      const ordinary = await Effect.runPromise(
        service.saveProxy({ address: "https://alice:sunshine@proxy-ordinary.example.com:8080" }),
      );
      const strong = await Effect.runPromise(
        service.saveProxy({ address: "https://alice:Pr0xy!Secret99@proxy-strong.example.com:8080" }),
      );

      expect(redactText("Good morning sunshine")).toBe("Good morning sunshine");
      expect(redactBeforeSend("Good morning sunshine")).toBe("Good morning sunshine");
      expect(redactBeforeSend("shipped sunshine today")).toBe("shipped sunshine today");
      expect(redactBeforeSend("Config uses Pr0xy!Secret99")).toBe("Config uses [redacted]");
      expect(containsSecret("Pr0xy!Secret99")).toBe(true);
      expect(containsSecret("sunshine")).toBe(true);

      replaceSecretValueGroup("browser-proxies", []);
      expect(redactBeforeSend("Config uses Pr0xy!Secret99")).toBe("Config uses Pr0xy!Secret99");

      const reloaded = createBrowserProfileService({ store, proxies, cipher, agents, browser: browserStub });
      expect(redactBeforeSend("Good morning sunshine")).toBe("Good morning sunshine");
      expect(redactBeforeSend("Config uses Pr0xy!Secret99")).toBe("Config uses [redacted]");

      await Effect.runPromise(reloaded.deleteProxy({ proxyId: strong.id, profileIds: [] }));
      expect(redactBeforeSend("Config uses Pr0xy!Secret99")).toBe("Config uses Pr0xy!Secret99");
      await Effect.runPromise(reloaded.deleteProxy({ proxyId: ordinary.id, profileIds: [] }));
      expect(containsSecret("sunshine")).toBe(false);
    } finally {
      database.close();
      await rm(directory, { recursive: true, force: true });
    }
  });
});
