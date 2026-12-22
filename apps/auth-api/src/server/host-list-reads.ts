import { isAccountBookmark, newerAccountBookmark } from "@openbot/contracts/account-bookmark";
import { withD1ReplicaReads, withD1ReplicaReadsOn } from "./d1-request-session";

const CHANGE_STORE_MS = 60_000;
const CHANGE_FRESH_MS = 5 * 60_000 + CHANGE_STORE_MS;
const CHANGE_EXISTS = "SELECT 1 FROM sqlite_master WHERE type = 'table' AND name = 'host_list_change'";
const CHANGE_SCHEMA =
  "CREATE TABLE IF NOT EXISTS host_list_change (slot INTEGER PRIMARY KEY CHECK (slot = 1), at INTEGER NOT NULL)";
const CHANGE_AT = "SELECT at FROM host_list_change WHERE slot = 1";
const CHANGE_SET = `INSERT INTO host_list_change(slot, at) VALUES (1, ?)
ON CONFLICT(slot) DO UPDATE SET at = excluded.at`;
const PROOF_MAX_AGE_MS = 6 * 60 * 60_000;
const PROOF_EXISTS = "SELECT 1 FROM sqlite_master WHERE type = 'table' AND name = 'host_list_proof'";
const PROOF_SCHEMA =
  "CREATE TABLE IF NOT EXISTS host_list_proof (slot INTEGER PRIMARY KEY CHECK (slot = 1), bookmark TEXT NOT NULL, at INTEGER NOT NULL)";
const PROOF_READ = "SELECT bookmark, at FROM host_list_proof WHERE slot = 1";
const PROOF_SET = `INSERT INTO host_list_proof(slot, bookmark, at) VALUES (1, ?, ?)
ON CONFLICT(slot) DO UPDATE SET bookmark = excluded.bookmark, at = excluded.at`;
const PROOF_DELETE = "DELETE FROM host_list_proof WHERE slot = 1";

export interface HostListClientBookmarks {
  readonly main: D1SessionBookmark | null;
  readonly host: D1SessionBookmark | null;
}

export interface HostListChangeSql {
  exec(query: string, ...bindings: (string | number)[]): { toArray(): Record<string, SqlStorageValue>[] };
}

export interface HostListReadResult<T> {
  readonly value: T;
  readonly bookmark: D1SessionBookmark | null;
  readonly hostBookmark: D1SessionBookmark | null;
}

interface HostListStart {
  readonly bookmark: D1SessionBookmark | null;
  readonly unbookmarked: D1SessionConstraint;
  readonly settles: boolean;
}

interface HostListProof {
  readonly bookmark: D1SessionBookmark;
  readonly at: number;
}

const PRIMARY: HostListStart = { bookmark: null, unbookmarked: "first-primary", settles: true };
const ANY_REPLICA: HostListStart = { bookmark: null, unbookmarked: "first-unconstrained", settles: false };

export class HostListReads {
  #bookmark: D1SessionBookmark | null = null;
  #state: "cold" | "changed" | "settled" = "cold";
  #changes = 0;
  #storedAt: number | null = null;
  #proof: HostListProof | null | undefined;

  constructor(
    readonly sql: HostListChangeSql,
    readonly now: () => number = Date.now,
  ) {}

  changed(): void {
    this.#changes += 1;
    this.#state = "changed";
    this.#dropProof();
    const now = this.now();
    if (this.#storedAt !== null && now - this.#storedAt < CHANGE_STORE_MS) return;
    if (this.#storedAt === null) this.sql.exec(CHANGE_SCHEMA);
    this.sql.exec(CHANGE_SET, now);
    this.#storedAt = now;
  }

  async read<T>(
    main: D1Database,
    mainBookmark: D1SessionBookmark | null,
    host: D1Database | undefined,
    client: HostListClientBookmarks | null,
    handle: () => Promise<T>,
  ): Promise<HostListReadResult<T>> {
    if (!host) return { ...(await withD1ReplicaReads(main, mainBookmark, handle)), hostBookmark: null };
    const changes = this.#changes;
    const start = this.#start(client);
    const { value, bookmarks, primaryReads } = await withD1ReplicaReadsOn(
      [
        { source: main, bookmark: mainBookmark, unbookmarked: "first-unconstrained" },
        { source: host, bookmark: start.bookmark, unbookmarked: start.unbookmarked },
      ],
      handle,
    );
    const hostBookmark = bookmarks[1] ?? null;
    const readPrimary = start === PRIMARY || primaryReads[1] === true;
    if ((start.settles || readPrimary) && hostBookmark !== null) {
      this.#bookmark = newerAccountBookmark(this.#bookmark, hostBookmark);
      if (changes === this.#changes) {
        if (this.#state === "cold" && readPrimary) this.#keepProof(this.#bookmark ?? hostBookmark);
        this.#state = "settled";
      }
    }
    return { value, bookmark: bookmarks[0] ?? null, hostBookmark };
  }

  #start(client: HostListClientBookmarks | null): HostListStart {
    if (this.#state === "changed") return PRIMARY;
    if (this.#state === "settled") return this.#settledStart(this.#bookmark, client);
    const changedAt = this.#changedAt();
    const proof = this.#usableProof(changedAt);
    if (proof !== null) return this.#settledStart(proof.bookmark, client);
    if (client === null || (changedAt !== null && this.now() - changedAt < CHANGE_FRESH_MS)) return PRIMARY;
    if (client.host !== null) return { bookmark: client.host, unbookmarked: "first-unconstrained", settles: true };
    return client.main === null ? ANY_REPLICA : PRIMARY;
  }

  #settledStart(bookmark: D1SessionBookmark | null, client: HostListClientBookmarks | null): HostListStart {
    return {
      bookmark: newerAccountBookmark(bookmark, client?.host ?? null),
      unbookmarked: "first-unconstrained",
      settles: true,
    };
  }

  #changedAt(): number | null {
    if (this.sql.exec(CHANGE_EXISTS).toArray().length === 0) return null;
    const at = this.sql.exec(CHANGE_AT).toArray()[0]?.at;
    return typeof at === "number" ? at : null;
  }

  #usableProof(changedAt: number | null): HostListProof | null {
    const proof = this.#storedProof();
    if (proof === null || this.now() - proof.at >= PROOF_MAX_AGE_MS) return null;
    return changedAt !== null && changedAt > proof.at ? null : proof;
  }

  #storedProof(): HostListProof | null {
    if (this.#proof !== undefined) return this.#proof;
    this.#proof = this.#readProof();
    return this.#proof;
  }

  #readProof(): HostListProof | null {
    if (this.sql.exec(PROOF_EXISTS).toArray().length === 0) return null;
    const row = this.sql.exec(PROOF_READ).toArray()[0];
    if (typeof row?.at !== "number" || typeof row.bookmark !== "string" || !isAccountBookmark(row.bookmark))
      return null;
    return { bookmark: row.bookmark, at: row.at };
  }

  #keepProof(bookmark: D1SessionBookmark): void {
    if (this.#usableProof(this.#changedAt()) !== null) return;
    const proof = { bookmark, at: this.now() };
    this.sql.exec(PROOF_SCHEMA);
    this.sql.exec(PROOF_SET, proof.bookmark, proof.at);
    this.#proof = proof;
  }

  #dropProof(): void {
    if (this.#storedProof() === null) return;
    this.sql.exec(PROOF_DELETE);
    this.#proof = null;
  }
}
