import { getRecord, getString } from "../protocol";
import { mcpCall } from "./thread-items";

const IN_USE =
  /\b(?:browser|profile|address|port|database|file|directory|folder|device|socket)\b[^\n\\]{0,80}?\b(?:already (?:running|open)|in use|is locked)\b|\b(?:conflicting|could not (?:set|get|acquire|obtain)|failed to (?:acquire|obtain)|unable to (?:acquire|obtain))\b[^\n\\]{0,30}?\block\b|\bused by another process\b|\b(?:EADDRINUSE|EBUSY|ProcessSingleton)\b|\bresource (?:busy|temporarily unavailable)\b|\bonly one usage of each socket address\b/iu;

const ENDED_BY_PERSON =
  /\buser (?:doesn't|does not|didn't|did not) (?:want|allow|approve)\b|\bby (?:the )?user\b(?! (?:data|profile))|\buser (?:cancell?ed|rejected|declined|denied|interrupted|stopped)\b|\btool call was interrupted before\b/iu;

interface ThreadCalls {
  turnId: string | null;
  answered: Set<string>;
  blocked: Map<string, string>;
  failedTools: Set<string>;
}

export class McpCallWatch {
  readonly #serverOf: (reported: string) => string | null;
  readonly #threads = new Map<string, ThreadCalls>();

  constructor(serverOf: (reported: string) => string | null) {
    this.#serverOf = serverOf;
  }

  serverInUse(params: unknown): { server: string | null } | null {
    const call = mcpCall(params);
    if (!call) return null;
    const answer = call.failed ? call.answer() : "";
    const inUse = IN_USE.test(answer);
    if (call.reported === null) return inUse ? { server: null } : null;
    const server = this.#serverOf(call.reported);
    if (server === null) return null;
    if (inUse || !ENDED_BY_PERSON.test(answer)) this.#record(params, server, call.tool, call.failed);
    return inUse ? { server } : null;
  }

  blockedServersAtTurnEnd(params: unknown): string[] {
    const threadId = getString(params, "threadId");
    const calls = threadId === null ? undefined : this.#threads.get(threadId);
    if (threadId === null || !calls) return [];
    this.#threads.delete(threadId);
    if (getString(getRecord(params, "turn"), "status") === "interrupted") return [];
    if (calls.failedTools.size > 0) this.#threads.set(threadId, newTurn(null, calls.failedTools));
    return [...new Set(calls.blocked.values())];
  }

  #record(params: unknown, server: string, tool: string, failed: boolean): void {
    const threadId = getString(params, "threadId");
    if (threadId === null) return;
    const turnId = getString(params, "turnId");
    let calls = this.#threads.get(threadId);
    if (!calls || (turnId !== null && calls.turnId !== null && calls.turnId !== turnId))
      calls = newTurn(turnId, calls?.failedTools ?? new Set());
    calls.turnId ??= turnId;
    this.#threads.set(threadId, calls);
    if (!failed) {
      calls.answered.add(server);
      calls.blocked.delete(tool);
      calls.failedTools.delete(tool);
      return;
    }
    if (!calls.answered.has(server) || calls.failedTools.has(tool)) calls.blocked.set(tool, server);
    calls.failedTools.add(tool);
  }
}

function newTurn(turnId: string | null, failedTools: Set<string>): ThreadCalls {
  return { turnId, answered: new Set(), blocked: new Map(), failedTools };
}
