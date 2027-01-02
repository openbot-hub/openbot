import { createHash, randomBytes } from "node:crypto";
import { chmod, mkdtemp, rm } from "node:fs/promises";
import { createServer, type Server, type Socket } from "node:net";
import { tmpdir } from "node:os";
import { join } from "node:path";
import {
  DASHBOARD_PAGE_LIMITS,
  type DashboardPage,
  type DashboardPageChange,
  isDashboardPageRevision,
  nextDashboardPageRevision,
} from "@openbot/contracts/ipc";
import { type DynamicRecord, isDynamicRecord } from "@openbot/contracts/runtime-values";
import { createOpenBotLogger } from "@openbot/logging";
import { Effect } from "effect";
import { DashboardPageChangeRefused } from "../dashboard-pages-store";
import { StoredStateFailure } from "../stored-state-effects";
import { DashboardPageFileError, readDashboardPageHtmlFile } from "./dashboard-page-files";
import type { AgentDashboardPages } from "./dashboard-page-tools";

export const PAGE_CAPABILITY_SOCKET_ENV = "OPENBOT_PAGE_SOCKET";
export const PAGE_CAPABILITY_TOKEN_ENV = "OPENBOT_PAGE_CAPABILITY";
export const DASHBOARD_PAGE_CAPABILITY_TTL_MS = 300_000;

export const DASHBOARD_PAGE_CAPABILITY_MAX_REPLY_BYTES = 4 * DASHBOARD_PAGE_LIMITS.html + 65_536;
const MAX_REQUEST_BYTES = DASHBOARD_PAGE_CAPABILITY_MAX_REPLY_BYTES;
const SOCKET_IDLE_TIMEOUT_MS = 40_000;
const CAPABILITY_OPS: Readonly<Record<CapabilityOp, true>> = { read: true, compareAndSwap: true };
const READ_KEYS: Readonly<Record<string, true>> = {
  action: true,
  pageId: true,
  routineId: true,
  scheduledFor: true,
  token: true,
};
const COMPARE_AND_SWAP_KEYS: Readonly<Record<string, true>> = {
  ...READ_KEYS,
  ifRevision: true,
  html: true,
  htmlFile: true,
  htmlSha256: true,
};
const FORBIDDEN_ACTIONS: Readonly<Record<string, true>> = {
  publish: true,
  unpublish: true,
  remove: true,
  list: true,
  show: true,
  write: true,
};
const logger = createOpenBotLogger("dashboard-page-capability");

type CapabilityOp = "read" | "compareAndSwap";

interface CapabilityRecord {
  agentId: string;
  routineId: string;
  scheduledFor: string;
  expiresAt: number;
  ops: Readonly<Record<CapabilityOp, true>>;
}

export interface MintedDashboardPageCapability {
  token: string;
  socketPath: string;
}

export interface PageCapabilityPage {
  pageId: string;
  title: string;
  madeByYou: true;
  html: string;
  revision: string;
  updatedAt: string;
}

export type PageCapabilityResponse =
  | { ok: true; atomicCompareAndSwap: true; page: PageCapabilityPage }
  | { ok: true; pageId: string; updated: true; revision: string }
  | { ok: false; error: string };

export interface MintDashboardPageCapabilityInput {
  agentId: string;
  routineId: string;
  scheduledFor: string;
}

/** What a routine check needs from the host to mint and revoke one-run page capabilities. */
export interface DashboardPageCapabilities {
  hasPages(agentId: string): boolean;
  mint(input: MintDashboardPageCapabilityInput): Promise<MintedDashboardPageCapability>;
  revoke(token: string): void;
}

export interface DashboardPageCapabilityHostOptions {
  pages: Pick<AgentDashboardPages, "getSnapshot" | "mutate"> | null;
  workspaceFor: (agentId: string) => string | undefined;
  ttlMs?: number;
  clock?: () => number;
  platform?: NodeJS.Platform;
}

class CapabilityRequestError extends Error {
  readonly code: string;

  constructor(code: string) {
    super(code);
    this.name = "CapabilityRequestError";
    this.code = code;
  }
}

function hashToken(token: string): string {
  return createHash("sha256").update(token, "utf8").digest("hex");
}

/**
 * In-host owner capability service for scheduled dashboard page refreshes.
 *
 * The socket is created inside a mode 0700 temporary directory and the socket itself is chmod 0600;
 * only the hash of each 256-bit bearer token is kept in memory, bound to (agentId, routineId,
 * scheduledFor) with a short TTL. The caller revokes the token when the routine check finishes.
 *
 * Residual exposure: a process running as the same OS user can read the routine child's environment
 * (for example /proc/<pid>/environ on Linux) and connect to the socket. Node's net module does not
 * expose SO_PEERCRED, so this service relies on the private directory/mode, the one-run lifetime and
 * revocation; a native helper could additionally bind connections to the expected peer credentials.
 *
 * HTML is stored as rendered content: the service checks size, encoding and the [redacted] marker but
 * does not sanitize markup. The existing Dashboard preview sandbox rules still apply.
 *
 * Windows named-pipe/ACL support is a follow-up: mint refuses on win32 and the routine check runs
 * without page credentials rather than attempting a filesystem Unix socket.
 */
export class DashboardPageCapabilityHost implements DashboardPageCapabilities {
  readonly #pages: Pick<AgentDashboardPages, "getSnapshot" | "mutate"> | null;
  readonly #workspaceFor: (agentId: string) => string | undefined;
  readonly #ttlMs: number;
  readonly #clock: () => number;
  readonly #platform: NodeJS.Platform;
  readonly #capabilities = new Map<string, CapabilityRecord>();
  readonly #sockets = new Set<Socket>();
  #server: Server | null = null;
  #socketDirectory: string | null = null;
  #socketPath: string | null = null;
  #starting: Promise<string> | null = null;
  #closed = false;

  constructor(options: DashboardPageCapabilityHostOptions) {
    this.#pages = options.pages;
    this.#workspaceFor = options.workspaceFor;
    this.#ttlMs = options.ttlMs ?? DASHBOARD_PAGE_CAPABILITY_TTL_MS;
    this.#clock = options.clock ?? Date.now;
    this.#platform = options.platform ?? process.platform;
  }

  hasPages(agentId: string): boolean {
    return this.#pages?.getSnapshot().pages.some((page) => page.agentId === agentId) ?? false;
  }

  async mint(input: MintDashboardPageCapabilityInput): Promise<MintedDashboardPageCapability> {
    if (!this.#pages) throw new Error("Dashboard pages are not available.");
    if (!input.agentId || !input.routineId || !input.scheduledFor) {
      throw new Error("A page capability needs agentId, routineId and scheduledFor.");
    }
    if (this.#platform === "win32") {
      throw new Error("Dashboard page capability sockets are not supported on Windows yet.");
    }
    if (!this.hasPages(input.agentId)) throw new Error("The agent does not own a dashboard page.");
    const socketPath = await this.#ensureListening();
    const token = randomBytes(32).toString("base64url");
    this.#capabilities.set(hashToken(token), {
      agentId: input.agentId,
      routineId: input.routineId,
      scheduledFor: input.scheduledFor,
      expiresAt: this.#clock() + this.#ttlMs,
      ops: CAPABILITY_OPS,
    });
    return { token, socketPath };
  }

  revoke(token: string): void {
    if (token.length === 0) return;
    this.#capabilities.delete(hashToken(token));
  }

  async close(): Promise<void> {
    this.#closed = true;
    this.#capabilities.clear();
    for (const socket of this.#sockets) socket.destroy();
    this.#sockets.clear();
    if (this.#starting) {
      await this.#starting.catch(() => undefined);
      this.#starting = null;
    }
    const server = this.#server;
    this.#server = null;
    this.#socketPath = null;
    if (server) {
      const closed = Promise.withResolvers<void>();
      server.close(() => closed.resolve());
      await closed.promise;
    }
    const directory = this.#socketDirectory;
    this.#socketDirectory = null;
    if (directory) await rm(directory, { recursive: true, force: true });
  }

  /** Handle one decoded request. Exposed for in-process policy tests as well as socket requests. */
  async handle(request: unknown): Promise<PageCapabilityResponse> {
    if (!isDynamicRecord(request)) return { ok: false, error: "bad-request" };
    const action = request.action;
    if (action !== "read" && action !== "compareAndSwap") {
      if (typeof action === "string" && FORBIDDEN_ACTIONS[action]) {
        return { ok: false, error: "forbidden-action" };
      }
      return { ok: false, error: "bad-request" };
    }
    const allowedKeys = action === "read" ? READ_KEYS : COMPARE_AND_SWAP_KEYS;
    if (Object.keys(request).some((key) => !allowedKeys[key])) {
      return { ok: false, error: "bad-request" };
    }
    try {
      const capability = this.#authorize(request.token, request.routineId, request.scheduledFor);
      if (!capability.ops[action]) throw new CapabilityRequestError("forbidden-action");
      const pageId = request.pageId;
      if (typeof pageId !== "string" || pageId.length === 0) throw new CapabilityRequestError("bad-request");
      if (action === "read") return this.#read(capability, pageId);
      return await this.#compareAndSwap(capability, request, pageId);
    } catch (error) {
      if (error instanceof CapabilityRequestError) return { ok: false, error: error.code };
      logger.warn("A dashboard page capability request failed.");
      return { ok: false, error: "internal-error" };
    }
  }

  #authorize(token: unknown, routineId: unknown, scheduledFor: unknown): CapabilityRecord {
    if (typeof token !== "string" || token.length === 0) throw new CapabilityRequestError("missing-capability");
    if (typeof routineId !== "string" || routineId.length === 0) throw new CapabilityRequestError("missing-routine");
    if (typeof scheduledFor !== "string" || scheduledFor.length === 0) {
      throw new CapabilityRequestError("missing-schedule");
    }
    const key = hashToken(token);
    const capability = this.#capabilities.get(key);
    if (!capability) throw new CapabilityRequestError("bad-capability");
    if (capability.routineId !== routineId) throw new CapabilityRequestError("bad-routine");
    if (capability.scheduledFor !== scheduledFor) throw new CapabilityRequestError("bad-schedule");
    if (this.#clock() > capability.expiresAt) throw new CapabilityRequestError("expired-capability");
    return capability;
  }

  #requirePages(): Pick<AgentDashboardPages, "getSnapshot" | "mutate"> {
    if (!this.#pages) throw new CapabilityRequestError("unknown-page");
    return this.#pages;
  }

  #ownedPage(capability: CapabilityRecord, pageId: string): DashboardPage {
    const page = this.#requirePages()
      .getSnapshot()
      .pages.find((candidate) => candidate.id === pageId);
    if (!page) throw new CapabilityRequestError("unknown-page");
    if (page.agentId !== capability.agentId) throw new CapabilityRequestError("not-owner");
    return page;
  }

  #readReply(page: DashboardPage, html: string, revision: string): PageCapabilityResponse {
    return {
      ok: true,
      atomicCompareAndSwap: true,
      page: {
        pageId: page.id,
        title: page.title,
        madeByYou: true,
        html,
        revision,
        updatedAt: page.updatedAt,
      },
    };
  }

  #read(capability: CapabilityRecord, pageId: string): PageCapabilityResponse {
    const page = this.#ownedPage(capability, pageId);
    const reply = this.#readReply(page, page.html ?? "", page.revision);
    if (Buffer.byteLength(`${JSON.stringify(reply)}\n`, "utf8") > DASHBOARD_PAGE_CAPABILITY_MAX_REPLY_BYTES) {
      throw new CapabilityRequestError("content-too-large");
    }
    return reply;
  }

  async #compareAndSwap(
    capability: CapabilityRecord,
    request: DynamicRecord,
    pageId: string,
  ): Promise<PageCapabilityResponse> {
    if (request.html !== undefined && request.htmlFile !== undefined) {
      throw new CapabilityRequestError("bad-request");
    }
    let html: unknown;
    if (request.htmlFile !== undefined) {
      if (typeof request.htmlFile !== "string") throw new CapabilityRequestError("bad-request");
      let workspace: string | undefined;
      try {
        workspace = this.#workspaceFor(capability.agentId);
      } catch {
        workspace = undefined;
      }
      if (workspace === undefined || workspace.length === 0) throw new CapabilityRequestError("no-workspace");
      try {
        html = await readDashboardPageHtmlFile(workspace, request.htmlFile);
      } catch (error) {
        if (error instanceof DashboardPageFileError) throw new CapabilityRequestError(error.code);
        throw error;
      }
    } else {
      html = request.html;
    }
    const htmlSha256 = request.htmlSha256;
    if (htmlSha256 !== undefined && (typeof htmlSha256 !== "string" || !/^[0-9a-f]{64}$/u.test(htmlSha256))) {
      throw new CapabilityRequestError("bad-request");
    }
    const existing = this.#ownedPage(capability, pageId);
    const ifRevision = request.ifRevision;
    if (ifRevision === undefined || typeof ifRevision !== "string" || ifRevision.length === 0) {
      throw new CapabilityRequestError("revision-required");
    }
    if (!isDashboardPageRevision(ifRevision)) throw new CapabilityRequestError("bad-revision");
    if (typeof html !== "string" || html.trim().length === 0 || html.includes("[redacted]")) {
      throw new CapabilityRequestError("invalid-content");
    }
    if (html.length > DASHBOARD_PAGE_LIMITS.html) throw new CapabilityRequestError("content-too-large");
    if (typeof htmlSha256 === "string" && createHash("sha256").update(html, "utf8").digest("hex") !== htmlSha256) {
      throw new CapabilityRequestError("digest-mismatch");
    }
    if (existing.revision !== ifRevision) throw new CapabilityRequestError("conflict");
    const candidateReply = this.#readReply(existing, html, nextDashboardPageRevision(existing.revision));
    if (Buffer.byteLength(`${JSON.stringify(candidateReply)}\n`, "utf8") > DASHBOARD_PAGE_CAPABILITY_MAX_REPLY_BYTES) {
      throw new CapabilityRequestError("content-too-large");
    }
    const change: DashboardPageChange = {
      type: "write",
      ifRevision,
      page: { id: pageId, agentId: capability.agentId, title: existing.title, html },
    };
    try {
      const next = await Effect.runPromise(this.#requirePages().mutate(change));
      const updated = next.pages.find((candidate) => candidate.id === pageId);
      if (!updated) throw new CapabilityRequestError("unknown-page");
      return { ok: true, pageId, updated: true, revision: updated.revision };
    } catch (error) {
      if (error instanceof CapabilityRequestError) throw error;
      const cause = error instanceof StoredStateFailure ? error.cause : error;
      if (cause instanceof DashboardPageChangeRefused) {
        const code =
          cause.reason === "changed"
            ? "conflict"
            : cause.reason === "unknown-page"
              ? "unknown-page"
              : "invalid-content";
        throw new CapabilityRequestError(code);
      }
      throw error;
    }
  }

  #ensureListening(): Promise<string> {
    if (this.#socketPath) return Promise.resolve(this.#socketPath);
    if (this.#closed) return Promise.reject(new Error("The page capability host is closed."));
    this.#starting ??= this.#startServer().catch((error) => {
      this.#starting = null;
      throw error;
    });
    return this.#starting;
  }

  async #startServer(): Promise<string> {
    const directory = await mkdtemp(join(tmpdir(), "openbot-pages-"));
    await chmod(directory, 0o700);
    const socketPath = join(directory, "pages.sock");
    const server = createServer((socket) => this.#serveConnection(socket));
    try {
      const listening = Promise.withResolvers<void>();
      const onError = (error: Error) => listening.reject(error);
      server.once("error", onError);
      server.listen(socketPath, () => {
        server.off("error", onError);
        listening.resolve();
      });
      await listening.promise;
      server.on("error", () => logger.warn("The dashboard page capability socket server reported an error."));
      await chmod(socketPath, 0o600);
    } catch (error) {
      server.close();
      await rm(directory, { recursive: true, force: true });
      throw error;
    }
    this.#server = server;
    this.#socketDirectory = directory;
    this.#socketPath = socketPath;
    return socketPath;
  }

  #serveConnection(socket: Socket): void {
    this.#sockets.add(socket);
    const chunks: Buffer[] = [];
    let bytes = 0;
    let handled = false;
    socket.setTimeout(SOCKET_IDLE_TIMEOUT_MS, () => socket.destroy());
    socket.on("close", () => {
      handled = true;
      this.#sockets.delete(socket);
    });
    socket.on("error", () => {
      handled = true;
      socket.destroy();
    });
    const reply = (answer: PageCapabilityResponse) => {
      if (socket.destroyed) return;
      const text = `${JSON.stringify(answer)}\n`;
      if (Buffer.byteLength(text, "utf8") <= DASHBOARD_PAGE_CAPABILITY_MAX_REPLY_BYTES) {
        socket.end(text);
        return;
      }
      const bounded: PageCapabilityResponse = { ok: false, error: "content-too-large" };
      socket.end(`${JSON.stringify(bounded)}\n`);
    };
    const refuseBadRequest = () => {
      handled = true;
      reply({ ok: false, error: "bad-request" });
    };
    socket.on("data", (chunk: Buffer) => {
      if (handled) return;
      bytes += chunk.length;
      if (bytes > MAX_REQUEST_BYTES) {
        refuseBadRequest();
        return;
      }
      chunks.push(chunk);
      const joined = Buffer.concat(chunks, bytes);
      const newline = joined.indexOf(0x0a);
      if (newline === -1) return;
      handled = true;
      const line = joined.subarray(0, newline);
      if (line.length === 0 || line.length > MAX_REQUEST_BYTES) {
        refuseBadRequest();
        return;
      }
      void this.#handleLine(line)
        .then(reply)
        .catch(() => reply({ ok: false, error: "internal-error" }));
    });
    socket.on("end", () => {
      if (!handled && bytes > 0) refuseBadRequest();
    });
  }

  async #handleLine(line: Buffer): Promise<PageCapabilityResponse> {
    let request: unknown;
    try {
      request = JSON.parse(line.toString("utf8"));
    } catch {
      return { ok: false, error: "bad-request" };
    }
    return this.handle(request);
  }
}
