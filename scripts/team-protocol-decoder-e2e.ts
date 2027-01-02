import assert from "node:assert/strict";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { resolve } from "node:path";
import {
  createTeamProtocolV2Event,
  decodeTeamProtocolSupportV1,
  decodeTeamProtocolSupportV9,
  decodeTeamProtocolSupportV10,
  decodeTeamProtocolV1Event,
  decodeTeamProtocolV1HttpRequest,
  decodeTeamProtocolV2CurrentEvent,
  decodeTeamProtocolV3CurrentHttpRequest,
  TEAM_PROTOCOL_V1,
  TEAM_PROTOCOL_V3,
} from "@openbot/contracts/team-protocol";
import { TEAM_PROTOCOL_CAPABILITY_LIMITS } from "@openbot/contracts/team-protocol/capability-limits";
import { sourceText } from "@openbot/i18n/source";
import { Deferred, Effect } from "effect";
import { TEAM_UI_BLOCK_ADMIN_ACTIONS_CAPABILITY } from "../packages/contracts/src/team-protocol/ui-block-admin-actions-v1";
import { TEAM_UI_BLOCK_ARCHIVE_THREADS_CAPABILITY } from "../packages/contracts/src/team-protocol/ui-block-archive-threads-v1";
import { TEAM_UI_BLOCK_AUTO_ANSWER_CAPABILITY } from "../packages/contracts/src/team-protocol/ui-block-auto-answer-v1";
import { TEAM_UI_BLOCK_HEALTH_CAPABILITY } from "../packages/contracts/src/team-protocol/ui-block-health-v1";
import { TEAM_UI_BLOCK_LOCATION_CAPABILITY } from "../packages/contracts/src/team-protocol/ui-block-location-v1";
import { TEAM_UI_BLOCK_VAULT_CAPABILITY } from "../packages/contracts/src/team-protocol/ui-block-vault-v1";
import { decodeTeamProtocolV4BaseCurrentHttpRequest } from "../packages/contracts/src/team-protocol/v4-base-adapter";
import { decodeTeamProtocolV5BaseCurrentHttpRequest } from "../packages/contracts/src/team-protocol/v5-base-adapter";
import {
  decodeTeamProtocolV6BaseEvent,
  decodeTeamProtocolV6BaseHttpRequest,
} from "../packages/contracts/src/team-protocol/v6-base";
import {
  decodeTeamProtocolV7BaseEvent,
  decodeTeamProtocolV7BaseHttpRequest,
} from "../packages/contracts/src/team-protocol/v7-base";
import {
  decodeTeamProtocolV8BaseEvent,
  decodeTeamProtocolV8BaseHttpRequest,
} from "../packages/contracts/src/team-protocol/v8-base";
import {
  decodeTeamProtocolV8BaseCurrentEvent,
  encodeTeamProtocolV8BaseCurrentEvent,
} from "../packages/contracts/src/team-protocol/v8-base-adapter";
import {
  decodeTeamCapabilitiesV10,
  TEAM_PROTOCOL_V10,
  TEAM_PROTOCOL_V10_ABSENT_LIMIT,
} from "../packages/contracts/src/team-protocol/v10";
import { shownTurnProgress } from "../packages/team-client/src/turn-progress";
import { decodeConversationWithReadState } from "../src/main/remote-conversation-decoding";
import { decodeRemoteBody } from "../src/main/remote-server-http";
import { SignInRelayClient } from "../src/main/sign-in-relay-client";

const ROOT = resolve(import.meta.dirname, "..");
const FIXTURE_PATH = resolve(ROOT, "packages/contracts/src/team-protocol/fixtures/decoder-edge-cases.json");
const REPORT_PATH = resolve(ROOT, ".openbot-build/team-protocol-decoder-e2e/report.json");
const fixture = JSON.parse(await readFile(FIXTURE_PATH, "utf8"));

const steps: { name: string; passed: boolean; error?: string }[] = [];

function step(name: string, run: () => void): void {
  try {
    run();
    steps.push({ name, passed: true });
  } catch (error) {
    steps.push({ name, passed: false, error: error instanceof Error ? error.message : String(error) });
  }
}

function oversized(length: number): string[] {
  return Array.from({ length }, (_, index) => `capability-${index}`);
}

step("all released protocols are represented", () => {
  const released = Object.keys(TEAM_PROTOCOL_CAPABILITY_LIMITS).map(Number);
  assert.equal(released[0], TEAM_PROTOCOL_V1);
  assert.ok(released.includes(TEAM_PROTOCOL_V3));
  assert.equal(Math.max(...released), TEAM_PROTOCOL_V10);
  assert.deepEqual(
    released,
    Array.from({ length: TEAM_PROTOCOL_V10 }, (_, index) => index + 1),
  );
});

step("protocol 1 event ignores unknown optional fields", () => {
  assert.deepEqual(decodeTeamProtocolV1Event(fixture.event), {
    kind: "known",
    event: { type: "conversation-invalidated", botId: "agent-1", revision: 7 },
  });
});

step("protocol 2 event round trips", () => {
  const frame = createTeamProtocolV2Event(42, fixture.event);
  assert.equal(decodeTeamProtocolV2CurrentEvent(frame).status, "known");
});

step("protocol 3 rejects malformed duplicate requests", () => {
  assert.throws(() => decodeTeamProtocolV3CurrentHttpRequest("POST", "/v1/agents/agent-1/duplicate", {}));
});

step("provider-aware protocols round trip a valid request", () => {
  const route = "PATCH";
  const path = "/v1/agents/agent-1";
  assert.deepEqual(decodeTeamProtocolV4BaseCurrentHttpRequest(route, path, { provider: "codex" }), {
    provider: "codex",
  });
  assert.deepEqual(decodeTeamProtocolV5BaseCurrentHttpRequest(route, path, { provider: "codex" }), {
    provider: "codex",
  });
  assert.deepEqual(decodeTeamProtocolV6BaseHttpRequest(route, path, { provider: "cursor" }), { provider: "cursor" });
  assert.deepEqual(decodeTeamProtocolV7BaseHttpRequest(route, path, { provider: "pi" }), { provider: "pi" });
  assert.deepEqual(
    decodeTeamProtocolV8BaseHttpRequest(route, path, fixture.providerAwareRequest),
    fixture.providerAwareRequest,
  );
});

step("provider-aware event keeps unknown event optional data compatible", () => {
  assert.deepEqual(decodeTeamProtocolV6BaseEvent(fixture.event), {
    kind: "known",
    event: { type: "conversation-invalidated", botId: "agent-1", revision: 7 },
  });
  assert.deepEqual(decodeTeamProtocolV7BaseEvent(fixture.unknownEvent), { kind: "unknown", type: "future-event" });
  assert.deepEqual(decodeTeamProtocolV8BaseEvent(fixture.providerAwareEvent), {
    kind: "known",
    event: { type: "team-direct-typing", senderMemberId: "member-1", recipientMemberId: "member-2", typing: true },
  });
});

step("protocol 9 and 10 support responses decode", () => {
  assert.deepEqual(decodeTeamProtocolSupportV9(fixture.support).protocol, { minimum: 1, maximum: 10 });
  const decoded = decodeTeamProtocolSupportV10({ ...fixture.support, ...fixture.v10 });
  assert.deepEqual(decoded.absent, fixture.v10.absent);
});

step("parallel call fields of turn progress stay optional", () => {
  const plain = {
    type: "turn-progress",
    agentId: "agent-1",
    threadId: "thread-1",
    turnId: "turn-1",
    detail: "Running the sleep command…",
    running: true,
    activity: "running",
  } as const;
  const parallel = {
    ...plain,
    callId: "call-3",
    openCalls: { count: 3, detail: plain.detail, activity: plain.activity },
  } as const;
  for (const event of [plain, parallel]) {
    const frame = encodeTeamProtocolV8BaseCurrentEvent(event);
    assert.ok(frame);
    assert.deepEqual(decodeTeamProtocolV8BaseCurrentEvent(JSON.parse(frame)), { kind: "known", event });
  }
  for (const openCalls of [{ ...parallel.openCalls, count: 0 }, { ...parallel.openCalls, detail: "" }, 3])
    assert.equal(decodeTeamProtocolV8BaseCurrentEvent({ ...parallel, openCalls }).kind, "invalid");
  assert.deepEqual(shownTurnProgress(plain), { detail: plain.detail, activity: "running" });
  assert.equal(shownTurnProgress(parallel).detail, "Running 3 steps…");
});

step("malformed known fields fail closed", () => {
  assert.deepEqual(decodeTeamProtocolV1Event(fixture.malformedEvent), {
    kind: "invalid",
    type: "conversation-invalidated",
  });
  assert.throws(() => decodeTeamProtocolV1HttpRequest("POST", "/v1/invitations/preview", { inviteToken: 7 }));
  assert.throws(() => decodeTeamProtocolSupportV1({ ...fixture.support, protocol: { minimum: "1", maximum: 10 } }));
});

step("capability and absent lists enforce released limits", () => {
  assert.throws(() =>
    decodeTeamProtocolSupportV1({
      ...fixture.support,
      capabilities: oversized(TEAM_PROTOCOL_CAPABILITY_LIMITS[1] + 1),
    }),
  );
  assert.throws(() =>
    decodeTeamProtocolSupportV9({
      ...fixture.support,
      capabilities: oversized(TEAM_PROTOCOL_CAPABILITY_LIMITS[9] + 1),
    }),
  );
  assert.equal(
    decodeTeamCapabilitiesV10(fixture.v10.capabilities, oversized(TEAM_PROTOCOL_V10_ABSENT_LIMIT)).absent.length,
    TEAM_PROTOCOL_V10_ABSENT_LIMIT,
  );
  assert.throws(() =>
    decodeTeamCapabilitiesV10(fixture.v10.capabilities, oversized(TEAM_PROTOCOL_V10_ABSENT_LIMIT + 1)),
  );
});

step("decodeRemoteBody keeps all UI block extensions when capabilities are negotiated", () => {
  const wire = {
    botId: "agent-1",
    threadId: "thread-1",
    activeTurnId: null,
    revision: 1,
    messages: [
      {
        id: "msg-confirm",
        author: "agent",
        text: "Confirm",
        createdAt: "2027-01-01T00:00:00.000Z",
        status: "completed",
        uiBlock: {
          version: 1,
          blockId: "blk-confirm",
          spec: { type: "confirm", title: "Confirm", actions: [{ id: "act-1", label: "Run" }] },
          state: {
            status: "pending",
            autoAnswer: { at: "2027-01-01T00:05:00.000Z", actionId: "act-1", allowed: true },
          },
          adminActionIds: ["act-1"],
          archiveThreads: [{ id: "task-1", title: "Old", updatedAt: "2027-01-01T00:00:00.000Z" }],
        },
      },
      {
        id: "msg-form",
        author: "agent",
        text: "Form",
        createdAt: "2027-01-01T00:00:01.000Z",
        status: "completed",
        uiBlock: {
          version: 1,
          blockId: "blk-form",
          spec: { type: "form", title: "Details", fields: [{ id: "u", kind: "text", label: "User" }] },
          state: { status: "pending" },
          vault: { kind: "login" },
          location: true,
          health: { action: "write", entries: [{ type: "steps", value: 1000, start: "2027-01-01T00:00:00.000Z" }] },
        },
      },
    ],
    readState: { unreadCount: 0, firstUnreadMessageId: null, throughMessageId: "msg-form" },
  };
  const allCaps = [
    TEAM_UI_BLOCK_AUTO_ANSWER_CAPABILITY,
    TEAM_UI_BLOCK_VAULT_CAPABILITY,
    TEAM_UI_BLOCK_LOCATION_CAPABILITY,
    TEAM_UI_BLOCK_HEALTH_CAPABILITY,
    TEAM_UI_BLOCK_ADMIN_ACTIONS_CAPABILITY,
    TEAM_UI_BLOCK_ARCHIVE_THREADS_CAPABILITY,
  ] as const;
  const decoded = decodeRemoteBody(
    "GET",
    "/v1/agents/agent-1/conversation",
    200,
    wire,
    TEAM_PROTOCOL_V10,
    allCaps,
    decodeConversationWithReadState,
  );
  const firstBlock = decoded.messages[0]?.uiBlock;
  const secondBlock = decoded.messages[1]?.uiBlock;
  assert.ok(firstBlock && firstBlock.state.status === "pending");
  assert.deepEqual(firstBlock.state.autoAnswer, {
    at: "2027-01-01T00:05:00.000Z",
    actionId: "act-1",
    allowed: true,
  });
  assert.deepEqual(firstBlock.adminActionIds, ["act-1"]);
  assert.equal(Array.isArray(firstBlock.archiveThreads), true);
  assert.deepEqual(secondBlock?.vault, { kind: "login" });
  assert.equal(secondBlock?.location, true);
  assert.deepEqual(secondBlock?.health, {
    action: "write",
    entries: [{ type: "steps", value: 1000, start: "2027-01-01T00:00:00.000Z" }],
  });
  const withoutCaps = decodeRemoteBody(
    "GET",
    "/v1/agents/agent-1/conversation",
    200,
    wire,
    TEAM_PROTOCOL_V10,
    [],
    decodeConversationWithReadState,
  );
  const plainFirst = withoutCaps.messages[0]?.uiBlock;
  const plainSecond = withoutCaps.messages[1]?.uiBlock;
  assert.ok(plainFirst && plainFirst.state.status === "pending");
  assert.equal(plainFirst.state.autoAnswer, undefined);
  assert.equal(plainSecond?.vault, undefined);
  assert.equal(plainSecond?.location, undefined);
  assert.equal(plainSecond?.health, undefined);
});

await (async () => {
  try {
    const cancelledFlows: string[] = [];
    const polled = await Effect.runPromise(Deferred.make<void>());
    const relay = new SignInRelayClient({
      openExternal: async () => undefined,
      language: { locale: "en", translate: sourceText },
      ownListener: () => null,
      deepLinkRedirectUrl: () => undefined,
    });
    const runPromise = Effect.runPromise(
      relay.run("remote-1\0https://mcp.example", {
        start: Effect.succeed({ flowId: "flow-cancel-1" }),
        status: () =>
          Effect.gen(function* () {
            yield* Deferred.succeed(polled, undefined);
            return { authorizeUrl: null, callback: null, result: null };
          }),
        complete: () => Effect.succeed({ authorizeUrl: null, callback: null, result: null }),
        cancel: (flowId) =>
          Effect.sync(() => {
            cancelledFlows.push(flowId);
          }),
      }),
    );
    await Effect.runPromise(Deferred.await(polled));
    assert.equal(relay.cancel("remote-1\0https://mcp.example"), true);
    const result = await runPromise;
    assert.equal(result.toolCount, 0);
    assert.equal(typeof result.error, "string");
    assert.deepEqual(cancelledFlows, ["flow-cancel-1"]);
    assert.equal(relay.cancel("remote-1\0https://mcp.example"), false);
    steps.push({ name: "SignInRelayClient.cancel stops active flow and cancels remote relay", passed: true });
  } catch (error) {
    steps.push({
      name: "SignInRelayClient.cancel stops active flow and cancels remote relay",
      passed: false,
      error: error instanceof Error ? error.message : String(error),
    });
  }
})();

await mkdir(resolve(ROOT, ".openbot-build/team-protocol-decoder-e2e"), { recursive: true });
const failed = steps.filter((entry) => !entry.passed);
await writeFile(REPORT_PATH, `${JSON.stringify({ passed: failed.length === 0, steps }, null, 2)}\n`);
for (const entry of failed) process.stderr.write(`FAIL ${entry.name}: ${entry.error}\n`);
if (failed.length > 0) process.exitCode = 1;
