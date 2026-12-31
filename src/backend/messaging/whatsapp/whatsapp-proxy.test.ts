import { EventEmitter } from "node:events";
import { mkdtempSync, rmSync } from "node:fs";
import http from "node:http";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { Boom } from "@hapi/boom";
import { newStoreKey, WhatsAppAuthStore } from "@openbot/whatsapp/auth-store";
import type { UserFacingSocketConfig, WAMessage } from "@openbot/whatsapp/baileys";
import { makeOpenBotSignalRepository } from "@openbot/whatsapp/signal-repository";
import { Effect } from "effect";
import { HttpsProxyAgent } from "https-proxy-agent";
import { afterEach, describe, expect, it } from "vitest";
import WebSocket from "ws";
import { proxyUrlFromRules } from "../../proxy-rules";
import { downloadWhatsAppMedia } from "./whatsapp-media";
import {
  createWhatsAppProxyAgent,
  resolveWhatsAppProxyUrl,
  WHATSAPP_MEDIA_PROXY_URL,
  WHATSAPP_SOCKET_PROXY_URL,
  WHATSAPP_WEB_VERSION_URL,
} from "./whatsapp-proxy";
import { WhatsAppRuntime } from "./whatsapp-runtime";
import { WhatsAppSession, type WhatsAppSocket, webVersion } from "./whatsapp-session";

function createFakeSocket(): { socket: WhatsAppSocket; emitOpen: () => void; emitClose: (statusCode: number) => void } {
  const ev = new EventEmitter();
  const ws = new EventEmitter();
  const socket: WhatsAppSocket = {
    ev: {
      on(event, listener) {
        ev.on(event, listener);
      },
    },
    ws: {
      on(event, listener) {
        ws.on(event, listener);
        return ws;
      },
    },
    sendMessage: async () => undefined,
    requestPairingCode: async () => "12345678",
    sendPresenceUpdate: async () => undefined,
    logout: async () => undefined,
    end: () => undefined,
    groupFetchAllParticipating: async () => ({}),
    groupMetadata: async () => ({
      id: "1@g.us",
      owner: undefined,
      subject: "Group",
      participants: [],
    }),
    onWhatsApp: async () => [],
    updateMediaMessage: async (message) => message,
    signalRepository: {
      lidMapping: {
        getPNForLID: async () => null,
        getLIDForPN: async () => null,
      },
    },
  };
  return {
    socket,
    emitOpen: () => ev.emit("connection.update", { connection: "open" }),
    emitClose: (statusCode: number) =>
      ev.emit("connection.update", {
        connection: "close",
        lastDisconnect: { error: new Boom("closed", { statusCode }) },
      }),
  };
}

function startConnectTrapProxy(): Promise<{
  proxyUrl: string;
  targets: string[];
  close: () => Promise<void>;
}> {
  return new Promise((resolve, reject) => {
    const targets: string[] = [];
    const server = http.createServer((_req, res) => {
      res.writeHead(502);
      res.end();
    });
    server.on("connect", (req, socket) => {
      if (req.url) targets.push(req.url);
      socket.write("HTTP/1.1 502 Bad Gateway\r\n\r\n");
      socket.destroy();
    });
    server.once("error", reject);
    server.listen(0, "127.0.0.1", () => {
      const address = server.address();
      if (!address || typeof address === "string") {
        reject(new Error("Expected TCP address"));
        return;
      }
      resolve({
        proxyUrl: `http://127.0.0.1:${address.port}`,
        targets,
        close: () =>
          new Promise<void>((done) => {
            server.closeAllConnections();
            server.close(() => done());
          }),
      });
    });
  });
}

describe("proxyUrlFromRules", () => {
  it("returns null for DIRECT and unsupported or malformed rules", () => {
    expect(proxyUrlFromRules("DIRECT")).toBeNull();
    expect(proxyUrlFromRules("DIRECT; PROXY 127.0.0.1:7890")).toBeNull();
    expect(proxyUrlFromRules("SOCKS5 127.0.0.1:1080")).toBeNull();
    expect(proxyUrlFromRules("")).toBeNull();
    expect(proxyUrlFromRules("PROXY bad host:8080")).toBeNull();
    expect(proxyUrlFromRules("PROXY [::1")).toBeNull();
  });

  it("parses PROXY and HTTPS rules and skips unsupported entries before a valid rule", () => {
    expect(proxyUrlFromRules("PROXY 127.0.0.1:7890")).toBe("http://127.0.0.1:7890");
    expect(proxyUrlFromRules("HTTPS proxy.example.com:8443")).toBe("https://proxy.example.com:8443");
    expect(proxyUrlFromRules("SOCKS5 127.0.0.1:1080; PROXY 127.0.0.1:7890; DIRECT")).toBe("http://127.0.0.1:7890");
  });
});

describe("resolveWhatsAppProxyUrl", () => {
  it("returns null when omitted, direct, failing, throwing, timed out, or aborted", async () => {
    expect(await resolveWhatsAppProxyUrl(undefined, WHATSAPP_SOCKET_PROXY_URL)).toBeNull();
    expect(await resolveWhatsAppProxyUrl(() => Effect.succeed("DIRECT"), WHATSAPP_SOCKET_PROXY_URL)).toBeNull();
    expect(
      await resolveWhatsAppProxyUrl(() => Effect.die(new Error("proxy lookup crashed")), WHATSAPP_SOCKET_PROXY_URL),
    ).toBeNull();
    expect(
      await resolveWhatsAppProxyUrl(() => {
        throw new Error("sync lookup error");
      }, WHATSAPP_SOCKET_PROXY_URL),
    ).toBeNull();
    expect(await resolveWhatsAppProxyUrl(() => Effect.never, WHATSAPP_SOCKET_PROXY_URL, { timeoutMs: 15 })).toBeNull();

    const controller = new AbortController();
    const pending = resolveWhatsAppProxyUrl(() => Effect.never, WHATSAPP_SOCKET_PROXY_URL, {
      timeoutMs: 10_000,
      signal: controller.signal,
    });
    controller.abort();
    expect(await pending).toBeNull();
  });

  it("resolves HTTP and HTTPS proxy URLs", async () => {
    expect(await resolveWhatsAppProxyUrl(() => Effect.succeed("PROXY 127.0.0.1:7890"), WHATSAPP_SOCKET_PROXY_URL)).toBe(
      "http://127.0.0.1:7890",
    );
    expect(
      await resolveWhatsAppProxyUrl(() => Effect.succeed("HTTPS proxy.example.com:8443"), WHATSAPP_SOCKET_PROXY_URL),
    ).toBe("https://proxy.example.com:8443");
  });
});

describe("WhatsAppSession proxy wiring", () => {
  const dirs: string[] = [];

  afterEach(() => {
    for (const dir of dirs.splice(0)) rmSync(dir, { recursive: true, force: true });
  });

  function openStore(): WhatsAppAuthStore {
    const dir = mkdtempSync(join(tmpdir(), "openbot-wa-proxy-test-"));
    dirs.push(dir);
    return WhatsAppAuthStore.open({ path: join(dir, "auth.db"), key: newStoreKey() });
  }

  it("omits proxy agents when resolveProxy is omitted or resolves to DIRECT", async () => {
    for (const resolveProxy of [undefined, () => Effect.succeed("DIRECT")]) {
      const store = openStore();
      const configs: UserFacingSocketConfig[] = [];
      const versionProxies: Array<string | null | undefined> = [];
      const created = Promise.withResolvers<void>();
      const session = new WhatsAppSession({
        store,
        createSocket: (config) => {
          configs.push(config);
          created.resolve();
          return createFakeSocket().socket;
        },
        makeSignalRepository: makeOpenBotSignalRepository,
        fetchVersion: async (_timeoutMs, proxyUrl) => {
          versionProxies.push(proxyUrl);
          return [2, 3000, 1];
        },
        ...(resolveProxy ? { resolveProxy } : {}),
      });
      try {
        session.start();
        await created.promise;
        expect(versionProxies).toEqual([null]);
        expect(configs).toHaveLength(1);
        expect(configs[0]?.agent).toBeUndefined();
        expect(configs[0]?.fetchAgent).toBeUndefined();
      } finally {
        await Effect.runPromise(session.stop());
        store.close();
      }
    }
  });

  it("passes HttpsProxyAgent for socket and media uploads and forwards proxy URL to version fetch", async () => {
    const store = openStore();
    const queriedUrls: string[] = [];
    const configs: UserFacingSocketConfig[] = [];
    const versionProxies: Array<string | null | undefined> = [];
    const created = Promise.withResolvers<void>();
    const session = new WhatsAppSession({
      store,
      createSocket: (config) => {
        configs.push(config);
        created.resolve();
        return createFakeSocket().socket;
      },
      makeSignalRepository: makeOpenBotSignalRepository,
      fetchVersion: async (_timeoutMs, proxyUrl) => {
        versionProxies.push(proxyUrl);
        return [2, 3000, 2];
      },
      resolveProxy: (url) =>
        Effect.sync(() => {
          queriedUrls.push(url);
          return "PROXY 127.0.0.1:7890";
        }),
    });
    try {
      session.start();
      await created.promise;
      expect(queriedUrls).toEqual([WHATSAPP_WEB_VERSION_URL, WHATSAPP_SOCKET_PROXY_URL, WHATSAPP_MEDIA_PROXY_URL]);
      expect(versionProxies).toEqual(["http://127.0.0.1:7890"]);
      expect(configs).toHaveLength(1);
      const agent = configs[0]?.agent;
      const fetchAgent = configs[0]?.fetchAgent;
      expect(agent).toBeInstanceOf(HttpsProxyAgent);
      expect(fetchAgent).toBe(agent);
      if (agent instanceof HttpsProxyAgent) expect(agent.proxy.href).toBe("http://127.0.0.1:7890/");
    } finally {
      await Effect.runPromise(session.stop());
      store.close();
    }
  });

  it("creates distinct agents when socket and media endpoints resolve to different proxies", async () => {
    const store = openStore();
    const configs: UserFacingSocketConfig[] = [];
    const created = Promise.withResolvers<void>();
    const session = new WhatsAppSession({
      store,
      createSocket: (config) => {
        configs.push(config);
        created.resolve();
        return createFakeSocket().socket;
      },
      makeSignalRepository: makeOpenBotSignalRepository,
      fetchVersion: async () => [2, 3000, 3],
      resolveProxy: (url) =>
        Effect.succeed(url === WHATSAPP_MEDIA_PROXY_URL ? "HTTPS proxy.example.com:8443" : "PROXY 127.0.0.1:7890"),
    });
    try {
      session.start();
      await created.promise;
      const agent = configs[0]?.agent;
      const fetchAgent = configs[0]?.fetchAgent;
      expect(agent).toBeInstanceOf(HttpsProxyAgent);
      expect(fetchAgent).toBeInstanceOf(HttpsProxyAgent);
      expect(fetchAgent).not.toBe(agent);
      if (agent instanceof HttpsProxyAgent) expect(agent.proxy.href).toBe("http://127.0.0.1:7890/");
      if (fetchAgent instanceof HttpsProxyAgent) expect(fetchAgent.proxy.href).toBe("https://proxy.example.com:8443/");
    } finally {
      await Effect.runPromise(session.stop());
      store.close();
    }
  });

  it("falls back to direct connection when resolveProxy throws", async () => {
    const store = openStore();
    const configs: UserFacingSocketConfig[] = [];
    const versionProxies: Array<string | null | undefined> = [];
    const created = Promise.withResolvers<void>();
    const session = new WhatsAppSession({
      store,
      createSocket: (config) => {
        configs.push(config);
        created.resolve();
        return createFakeSocket().socket;
      },
      makeSignalRepository: makeOpenBotSignalRepository,
      fetchVersion: async (_timeoutMs, proxyUrl) => {
        versionProxies.push(proxyUrl);
        return [2, 3000, 4];
      },
      resolveProxy: () => {
        throw new Error("proxy resolver failed");
      },
    });
    try {
      session.start();
      await created.promise;
      expect(versionProxies).toEqual([null]);
      expect(configs[0]?.agent).toBeUndefined();
      expect(configs[0]?.fetchAgent).toBeUndefined();
    } finally {
      await Effect.runPromise(session.stop());
      store.close();
    }
  });

  it("aborts cleanly when stopped during proxy lookup without touching a closed store or creating a socket", async () => {
    const store = openStore();
    let createdSockets = 0;
    const lookupStarted = Promise.withResolvers<void>();
    const session = new WhatsAppSession({
      store,
      createSocket: () => {
        createdSockets += 1;
        return createFakeSocket().socket;
      },
      makeSignalRepository: makeOpenBotSignalRepository,
      fetchVersion: async () => [2, 3000, 5],
      resolveProxy: () => {
        lookupStarted.resolve();
        return Effect.never;
      },
    });
    session.start();
    await lookupStarted.promise;
    await Effect.runPromise(session.stop());
    store.close();
    await new Promise<void>((done) => setImmediate(done));
    expect(createdSockets).toBe(0);
  });

  it("ignores a stale pending proxy lookup after stop and restart", async () => {
    const store = openStore();
    const firstLookup = Promise.withResolvers<string>();
    const configs: UserFacingSocketConfig[] = [];
    const created = Promise.withResolvers<void>();
    let calls = 0;
    const session = new WhatsAppSession({
      store,
      createSocket: (config) => {
        configs.push(config);
        created.resolve();
        return createFakeSocket().socket;
      },
      makeSignalRepository: makeOpenBotSignalRepository,
      fetchVersion: async () => [2, 3000, 8],
      resolveProxy: () => {
        calls += 1;
        if (calls === 1) return Effect.promise(() => firstLookup.promise);
        return Effect.succeed("PROXY 127.0.0.1:7891");
      },
    });
    try {
      session.start();
      await Effect.runPromise(session.stop());
      session.start({ codeLink: true });
      firstLookup.resolve("PROXY 127.0.0.1:7890");
      await created.promise;
      await new Promise<void>((done) => setImmediate(done));
      expect(configs).toHaveLength(1);
      const agent = configs[0]?.agent;
      expect(agent).toBeInstanceOf(HttpsProxyAgent);
      if (agent instanceof HttpsProxyAgent) expect(agent.proxy.href).toBe("http://127.0.0.1:7891/");
    } finally {
      await Effect.runPromise(session.stop());
      store.close();
    }
  });

  it("forwards resolved proxy URL during 405 version recheck", async () => {
    const store = openStore();
    const fakeFirst = createFakeSocket();
    const versionProxies: Array<string | null | undefined> = [];
    let socketCount = 0;
    const firstCreated = Promise.withResolvers<void>();
    const secondCreated = Promise.withResolvers<void>();
    const session = new WhatsAppSession({
      store,
      pairing: true,
      createSocket: () => {
        socketCount += 1;
        if (socketCount === 1) {
          firstCreated.resolve();
          return fakeFirst.socket;
        }
        secondCreated.resolve();
        return createFakeSocket().socket;
      },
      makeSignalRepository: makeOpenBotSignalRepository,
      fetchVersion: async (_timeoutMs, proxyUrl) => {
        versionProxies.push(proxyUrl);
        return versionProxies.length === 1 ? [2, 3000, 9] : [2, 3000, 10];
      },
      resolveProxy: () => Effect.succeed("HTTPS proxy.example.com:8443"),
    });
    try {
      session.start();
      await firstCreated.promise;
      fakeFirst.emitClose(405);
      await secondCreated.promise;
      expect(versionProxies).toEqual(["https://proxy.example.com:8443", "https://proxy.example.com:8443"]);
      expect(socketCount).toBe(2);
    } finally {
      await Effect.runPromise(session.stop());
      store.close();
    }
  });

  it("forwards resolveProxy from WhatsAppRuntime into opened sessions", async () => {
    const dir = mkdtempSync(join(tmpdir(), "openbot-wa-runtime-proxy-"));
    dirs.push(dir);
    const configs: UserFacingSocketConfig[] = [];
    const created = Promise.withResolvers<void>();
    const runtime = new WhatsAppRuntime({
      root: dir,
      createSocket: (config) => {
        configs.push(config);
        created.resolve();
        return createFakeSocket().socket;
      },
      makeSignalRepository: makeOpenBotSignalRepository,
      fetchVersion: async () => [2, 3000, 6],
      resolveProxy: () => Effect.succeed("PROXY 127.0.0.1:7890"),
    });
    const handle = runtime.open("primary", newStoreKey());
    try {
      handle.session.start();
      await created.promise;
      expect(configs[0]?.agent).toBeInstanceOf(HttpsProxyAgent);
      expect(configs[0]?.fetchAgent).toBeInstanceOf(HttpsProxyAgent);
    } finally {
      await Effect.runPromise(handle.session.stop());
      runtime.closeAll();
    }
  });

  it("tunnels version fetch, WebSocket dial, and media download through an HTTP CONNECT proxy", async () => {
    const trap = await startConnectTrapProxy();
    const store = openStore();
    const dir = mkdtempSync(join(tmpdir(), "openbot-wa-media-proxy-"));
    dirs.push(dir);
    const session = new WhatsAppSession({
      store,
      createSocket: () => createFakeSocket().socket,
      makeSignalRepository: makeOpenBotSignalRepository,
      fetchVersion: async () => [2, 3000, 7],
      resolveProxy: () => Effect.succeed(`PROXY ${new URL(trap.proxyUrl).host}`),
    });
    try {
      const version = await webVersion(2_000, trap.proxyUrl);
      expect(version).toBeNull();
      expect(trap.targets).toContain("web.whatsapp.com:443");

      const agent = createWhatsAppProxyAgent(trap.proxyUrl);
      const wsError = Promise.withResolvers<void>();
      const socket = new WebSocket("wss://web.whatsapp.com/ws/chat", { agent });
      socket.once("error", () => wsError.resolve());
      socket.once("close", () => wsError.resolve());
      await wsError.promise;
      agent.destroy();
      expect(trap.targets.filter((target) => target === "web.whatsapp.com:443").length).toBeGreaterThanOrEqual(2);

      const mediaMessage: WAMessage = {
        key: { id: "media-1", remoteJid: "12345@s.whatsapp.net" },
        message: {
          imageMessage: {
            url: "https://mmg.whatsapp.net/o1/v/t24/f2/m234/sample",
            mediaKey: new Uint8Array(32),
          },
        },
      };
      await expect(downloadWhatsAppMedia(session, mediaMessage, join(dir, "out.bin"), 1024)).rejects.toThrow();
      expect(trap.targets).toContain("mmg.whatsapp.net:443");
    } finally {
      await Effect.runPromise(session.stop());
      store.close();
      await trap.close();
    }
  });
});
