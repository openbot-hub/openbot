import { randomBytes, timingSafeEqual } from "node:crypto";
import { createServer, type RequestListener, type Server } from "node:http";
import { Effect } from "effect";
import {
  type KeptStdioMcpRelay,
  type StdioMcpLaunch,
  type StdioMcpRelay,
  startKeptStdioMcpRelay,
} from "./mcp-stdio-relay";
import { type ProviderClientOperationError, providerCall } from "./provider-client-effects";

interface KeptRelay {
  readonly settings: string;
  readonly relay: KeptStdioMcpRelay;
  idle: boolean;
}

type WhileInUse = (work: Effect.Effect<boolean>) => Effect.Effect<boolean | null>;

export class McpRelayAddresses {
  #listening: Promise<{ server: Server; url: string }> | null = null;
  readonly #newest = new Map<string, KeptRelay>();
  readonly #serving = new Map<string, RequestListener>();

  readonly open = Effect.fn("McpRelayAddresses.open")(function* (
    this: McpRelayAddresses,
    owner: string,
    settings: string,
    launch: StdioMcpLaunch,
    whileInUse: WhileInUse,
  ): Effect.fn.Return<StdioMcpRelay, ProviderClientOperationError> {
    this.#listening ??= this.#listen();
    const listening = this.#listening;
    const { url } = yield* providerCall(() => listening).pipe(
      Effect.tapError(() =>
        Effect.sync(() => {
          if (this.#listening === listening) this.#listening = null;
        }),
      ),
    );
    const last = this.#newest.get(owner);
    if (last?.idle) {
      last.idle = false;
      const awake =
        last.settings === settings &&
        (yield* whileInUse(last.relay.wake(launch)).pipe(
          Effect.onInterrupt(() =>
            Effect.sync(() => {
              last.idle = true;
            }),
          ),
        ));
      if (awake) return this.#handle(owner, last);
      yield* last.relay.close().pipe(Effect.ignore);
    }
    const token = randomBytes(32).toString("base64url");
    const relay = startKeptStdioMcpRelay(launch, {
      url,
      token,
      serve: (listener) => {
        this.#serving.set(token, listener);
      },
      release: () => {
        this.#serving.delete(token);
      },
    });
    const kept: KeptRelay = { settings, relay, idle: false };
    this.#newest.set(owner, kept);
    return this.#handle(owner, kept);
  });

  readonly close = Effect.fn("McpRelayAddresses.close")(function* (
    this: McpRelayAddresses,
  ): Effect.fn.Return<void, ProviderClientOperationError> {
    const listening = this.#listening;
    this.#listening = null;
    const kept = [...this.#newest.values()];
    this.#newest.clear();
    yield* Effect.forEach(kept, ({ relay }) => relay.close().pipe(Effect.ignore), {
      concurrency: "unbounded",
      discard: true,
    });
    this.#serving.clear();
    if (!listening) return;
    yield* providerCall(async () => {
      const { server } = await listening;
      const closed = new Promise<void>((resolve) => server.close(() => resolve()));
      server.closeAllConnections();
      await closed;
    });
  });

  endSessions(): void {
    for (const { relay, idle } of this.#newest.values()) if (idle) relay.endSession();
  }

  #handle(owner: string, kept: KeptRelay): StdioMcpRelay {
    const { relay } = kept;
    return {
      url: relay.url,
      token: relay.token,
      callTool: relay.callTool,
      close: () =>
        Effect.suspend(() => {
          if (kept.idle) return Effect.void;
          const stopped = this.#newest.get(owner) === kept ? relay.sleep() : null;
          if (!stopped) return relay.close();
          kept.idle = true;
          return stopped;
        }),
    };
  }

  async #listen(): Promise<{ server: Server; url: string }> {
    const server = createServer((request, response) => {
      const listener = this.#listenerFor(request.headers.authorization);
      if (listener) listener(request, response);
      else response.writeHead(401).end();
    });
    await new Promise<void>((resolve, reject) => {
      server.once("error", reject);
      server.listen(0, "127.0.0.1", () => {
        server.off("error", reject);
        resolve();
      });
    });
    server.unref();
    const address = server.address();
    if (!address || typeof address === "string") {
      server.close();
      throw new Error("The MCP server relay has no port.");
    }
    return { server, url: `http://127.0.0.1:${address.port}/mcp` };
  }

  #listenerFor(authorization: string | undefined): RequestListener | null {
    const given = Buffer.from(authorization ?? "");
    for (const [token, listener] of this.#serving) {
      const expected = Buffer.from(`Bearer ${token}`);
      if (given.length === expected.length && timingSafeEqual(given, expected)) return listener;
    }
    return null;
  }
}
