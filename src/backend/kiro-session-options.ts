import type { ClientSideConnection, SessionConfigOption } from "@agentclientprotocol/sdk";
import { Effect } from "effect";

type Snapshot = { configOptions?: SessionConfigOption[] | null };
type Notice = { serial: number; options: SessionConfigOption[] };
type Receiver = (options: SessionConfigOption[]) => void;

export function kiroOptions(options: SessionConfigOption[]): SessionConfigOption[] {
  return options.map((item) => {
    if (item.type !== "select") return item;
    if (item.id === "model") return { ...item, category: "model" };
    if (item.id === "effortLevel") return { ...item, category: "thought_level" };
    return item;
  });
}

export class KiroSessionOptions {
  #serial = 0;
  readonly #connections = new WeakMap<
    ClientSideConnection,
    {
      latest: Map<string, Notice>;
      readers: Map<string, Set<Receiver>>;
    }
  >();

  mark(): number {
    return this.#serial;
  }

  #state(connection: ClientSideConnection) {
    let state = this.#connections.get(connection);
    if (!state) {
      state = { latest: new Map(), readers: new Map() };
      this.#connections.set(connection, state);
    }
    return state;
  }

  update(connection: ClientSideConnection, id: string, raw: SessionConfigOption[]): void {
    const state = this.#state(connection);
    const options = kiroOptions(raw);
    state.latest.delete(id);
    state.latest.set(id, { serial: ++this.#serial, options });
    if (state.latest.size > 32) {
      const oldest = state.latest.keys().next();
      if (!oldest.done) state.latest.delete(oldest.value);
    }
    for (const receive of state.readers.get(id) ?? []) receive(options);
  }

  read<T extends Snapshot>(
    connection: ClientSideConnection,
    since: number,
    id: string,
    response: T,
    remainingMs: number,
    ready: (options: SessionConfigOption[]) => boolean = (list) =>
      list.some((item) => item.type === "select" && item.category === "model"),
    preferNotice = false,
  ): Effect.Effect<T> {
    const state = this.#state(connection);
    const latest = state.latest.get(id);
    const original = kiroOptions(response.configOptions ?? []);
    const notice = latest && latest.serial > since ? latest.options : null;
    const options = notice && (ready(notice) || !ready(original)) ? notice : original;
    if ((ready(options) && (!preferNotice || (notice !== null && ready(notice)))) || remainingMs <= 0)
      return Effect.succeed({ ...response, configOptions: options });
    return Effect.callback<T>((resume) => {
      let current = options;
      const readers = state.readers.get(id) ?? new Set<Receiver>();
      state.readers.set(id, readers);
      const cleanup = () => {
        clearTimeout(timer);
        readers.delete(receive);
        if (readers.size === 0) state.readers.delete(id);
      };
      const finish = () => {
        cleanup();
        resume(Effect.succeed({ ...response, configOptions: current }));
      };
      const receive: Receiver = (updated) => {
        if (ready(updated) || !ready(current)) current = updated;
        if (ready(updated)) finish();
      };
      const timer = setTimeout(finish, Math.min(3_000, remainingMs));
      readers.add(receive);
      const check = state.latest.get(id);
      if (check && check.serial > since) receive(check.options);
      return Effect.sync(cleanup);
    });
  }
}
