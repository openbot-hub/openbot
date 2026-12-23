import { createSocket } from "node:dgram";
import { networkInterfaces } from "node:os";
import { Effect } from "effect";

interface LocalNetwork {
  readonly outgoing: string | null;
  readonly addresses: ReadonlySet<string>;
  readonly tunnels: ReadonlySet<string>;
}

const NO_HARDWARE_ADDRESS = "00:00:00:00:00:00";
const ROUTE_PROBE_ADDRESS = "203.0.113.1";
const ROUTE_PROBE_PORT = 443;

const outgoingAddress = Effect.callback<string | null>((resume) => {
  const socket = createSocket("udp4");
  let finished = false;
  const finish = (address: string | null) => {
    if (finished) return;
    finished = true;
    socket.close();
    resume(Effect.succeed(address));
  };
  socket.on("error", () => finish(null));
  socket.connect(ROUTE_PROBE_PORT, ROUTE_PROBE_ADDRESS, (error?: Error) =>
    finish(error ? null : socket.address().address),
  );
});

const readLocalNetwork = Effect.gen(function* () {
  const listed = yield* Effect.sync(() =>
    Object.values(networkInterfaces())
      .flatMap((entries) => entries ?? [])
      .filter((entry) => entry.family === "IPv4" && !entry.internal),
  );
  return {
    outgoing: yield* outgoingAddress,
    addresses: new Set(listed.map((entry) => entry.address)),
    tunnels: new Set(listed.filter((entry) => entry.mac === NO_HARDWARE_ADDRESS).map((entry) => entry.address)),
  } satisfies LocalNetwork;
}).pipe(Effect.catchCause(() => Effect.succeed(null)));

interface UsedAddress {
  readonly routed: boolean;
  readonly tunnel: boolean;
}

function usedAddresses({ outgoing, addresses, tunnels }: LocalNetwork): [string, UsedAddress][] {
  const used = outgoing === null ? [...addresses] : [outgoing];
  return used.map((address) => [address, { routed: outgoing !== null, tunnel: tunnels.has(address) }]);
}

function endedConnection(address: string, { routed, tunnel }: UsedAddress, now: LocalNetwork): boolean {
  if (address === now.outgoing) return false;
  if (!now.addresses.has(address)) return true;
  if (!routed) return false;
  return now.outgoing === null || tunnel || now.tunnels.has(now.outgoing);
}

export class SessionConnection {
  #used: ReadonlyMap<string, UsedAddress> = new Map();

  opened(): void {
    if (this.#used.size === 0) this.answered();
  }

  answered(): void {
    Effect.runFork(
      Effect.map(readLocalNetwork, (now) => {
        if (!now) return;
        const open = [...this.#used].filter(([address, used]) => !endedConnection(address, used, now));
        this.#used = new Map([...open, ...usedAddresses(now)]);
      }),
    );
  }

  readonly lost = Effect.fn("SessionConnection.lost")(function* (this: SessionConnection) {
    if (this.#used.size === 0) return false;
    const now = yield* readLocalNetwork;
    return now !== null && [...this.#used].some(([address, used]) => endedConnection(address, used, now));
  }).bind(this);
}
