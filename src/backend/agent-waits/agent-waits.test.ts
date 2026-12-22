// @vitest-environment node
import { DatabaseSync } from "node:sqlite";
import { sourceText } from "@openbot/i18n/source";
import { afterEach, describe, expect, it } from "vitest";
import type { OpenBotToolResponse } from "../agent/routine-tools";
import type { MailboxStore } from "../mailbox-store";
import type { OpenBotDatabase } from "../openbot-database";
import type { DynamicToolCallParams } from "../protocol";
import { AgentWaitStore } from "./agent-wait-store";
import { type AgentWaitCaller, AgentWaits, CLOSE_WAIT_TOOL } from "./agent-waits";

const databases: DatabaseSync[] = [];
afterEach(() => {
  for (const db of databases.splice(0)) db.close();
});

function openStore(): { store: AgentWaitStore; db: DatabaseSync } {
  const db = new DatabaseSync(":memory:");
  databases.push(db);
  db.exec(`CREATE TABLE agent_waits (
    wait_id TEXT PRIMARY KEY,
    agent_id TEXT NOT NULL,
    request_delivery_id TEXT NOT NULL,
    request_text TEXT NOT NULL,
    note TEXT NOT NULL,
    routine_id TEXT,
    created_at TEXT NOT NULL,
    woken_at TEXT,
    wake_delivery_id TEXT
  )`);
  const store = new AgentWaitStore({
    database: { connection: db } as unknown as OpenBotDatabase,
    createId: (() => {
      let next = 0;
      return () => `wait-${++next}`;
    })(),
  });
  return { store, db };
}

function waitsWith(store: AgentWaitStore): AgentWaits {
  return new AgentWaits({
    store,
    mailbox: { getDelivery: () => null } as unknown as MailboxStore,
    hooks: {
      emit: () => {},
      ownsRoutine: () => true,
      hasRoutine: () => true,
      requireKnownAgent: (agentId) => {
        if (agentId !== "chief" && agentId !== "helper") throw new Error(`Unknown agent ${agentId}`);
      },
      isSideThread: () => false,
    },
  });
}

function caller(agentId: string): AgentWaitCaller {
  return { agentId, inExecutionThread: false };
}

function closeWaits(waits: AgentWaits, arguments_: Record<string, unknown>, agentId: string): OpenBotToolResponse {
  const response = waits.handleTool(
    { tool: CLOSE_WAIT_TOOL, arguments: arguments_ } as unknown as DynamicToolCallParams,
    caller(agentId),
  );
  expect(response).not.toBeNull();
  return response as OpenBotToolResponse;
}

function failurePayload(response: OpenBotToolResponse): Record<string, unknown> {
  expect(response.success).toBe(false);
  const first = response.contentItems[0];
  return JSON.parse(first?.type === "inputText" ? first.text : "");
}

function openWait(store: AgentWaitStore, agentId: string): { id: string } {
  return store.open({
    agentId,
    requestMessageId: "m1",
    requestText: "watch the build",
    note: "the nightly build",
    routineId: null,
  });
}

describe("close_wait failures agree with list_waits", () => {
  it("names the agent that owns the wait", () => {
    const { store } = openStore();
    const wait = openWait(store, "chief");
    const payload = failurePayload(closeWaits(waitsWith(store), { waitId: wait.id, agentId: "helper" }, "helper"));
    expect(payload.error).toBe(sourceText("error.backend.agentWaitOtherOwner", { agent: "chief" }));
    expect(store.get("chief", wait.id)).not.toBeNull();
  });

  it("carries the current open waits in the gone failure", () => {
    const { store } = openStore();
    const wait = openWait(store, "chief");
    const payload = failurePayload(closeWaits(waitsWith(store), { waitId: "wait-missing" }, "chief"));
    expect(payload.agentId).toBe("chief");
    expect(payload.error).toBe(sourceText("error.backend.agentWaitGone"));
    expect(payload.waits).toEqual([
      {
        waitId: wait.id,
        note: "the nightly build",
        openedAt: expect.any(String),
        routineId: null,
        wokenAt: null,
      },
    ]);
    expect(store.get("chief", wait.id)).not.toBeNull();
  });

  it("closes an open wait and reports it gone afterwards", () => {
    const { store } = openStore();
    const wait = openWait(store, "chief");
    const closed = closeWaits(waitsWith(store), { waitId: wait.id }, "chief");
    expect(closed.success).toBe(true);
    expect(store.get("chief", wait.id)).toBeNull();
    const gone = failurePayload(closeWaits(waitsWith(store), { waitId: wait.id }, "chief"));
    expect(gone.error).toBe(sourceText("error.backend.agentWaitGone"));
    expect(gone.waits).toEqual([]);
  });
});
