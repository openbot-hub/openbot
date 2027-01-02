import assert from "node:assert/strict";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { resolve } from "node:path";
import type { McpServerConfig, McpTestResult } from "@openbot/contracts/ipc";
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
import {
  AGENT_WAITS_EVENTS_CAPABILITY,
  hostSendsAgentWaitsEvents,
} from "@openbot/contracts/team-protocol/agent-waits-events-v1";
import { TEAM_PROTOCOL_CAPABILITY_LIMITS } from "@openbot/contracts/team-protocol/capability-limits";
import { TEAM_HOST_CAPABILITIES } from "@openbot/contracts/team-protocol/current";
import { SIGN_IN_RELAY_ROUTES } from "@openbot/contracts/team-protocol/sign-in-relay-v1";
import { sourceText } from "@openbot/i18n/source";
import type { TeamApiRequest } from "@openbot/team-client/team-api-requests";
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

const WEB_MCP_RELAY_MODULE = "../src/renderer/src/features/web-client/web-mcp-relay";

interface WebMcpRelayModule {
  webMcpRelay: () => {
    signIn: (request: TeamApiRequest, config: McpServerConfig) => Promise<McpTestResult | null>;
    cancel: (url: string) => boolean;
  };
}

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

step("hostSendsAgentWaitsEvents recognizes both direct and current V10 host capability sets", () => {
  assert.equal(hostSendsAgentWaitsEvents(TEAM_HOST_CAPABILITIES), true);
  assert.equal(hostSendsAgentWaitsEvents([AGENT_WAITS_EVENTS_CAPABILITY]), true);
  assert.equal(hostSendsAgentWaitsEvents([]), false);
  assert.equal(hostSendsAgentWaitsEvents(undefined), false);
});

await (async () => {
  const within = async <T>(promise: Promise<T>, label: string): Promise<T> => {
    let timer: ReturnType<typeof setTimeout> | undefined;
    const outcome = await Promise.race([
      promise.then((value) => ({ timedOut: false as const, value })),
      new Promise<{ timedOut: true }>((resolve) => {
        timer = setTimeout(() => resolve({ timedOut: true }), 500);
      }),
    ]);
    if (timer) clearTimeout(timer);
    assert.equal(outcome.timedOut, false, `${label} hung past 500ms`);
    return outcome.value;
  };
  const expectedCancelled = sourceText("error.backend.mcpSignInCancelled");
  const mcpConfig: McpServerConfig = {
    id: "mcp-1",
    name: "M",
    url: "https://mcp.example",
    transport: "http",
    enabled: true,
    command: "",
    args: [],
    env: [],
    envPassthrough: [],
    workingDirectory: "",
    headers: [],
  };

  try {
    const cancelledFlows: string[] = [];
    const startStarted = await Effect.runPromise(Deferred.make<void>());
    const startReady = await Effect.runPromise(Deferred.make<{ flowId: string }>());
    const relay = new SignInRelayClient({
      openExternal: async () => undefined,
      language: { locale: "en", translate: sourceText },
      ownListener: () => null,
      deepLinkRedirectUrl: () => undefined,
    });
    const key = "remote-1\0https://mcp.example";
    const beforeStartPromise = Effect.runPromise(
      relay.run(key, {
        start: Effect.gen(function* () {
          yield* Deferred.succeed(startStarted, undefined);
          return yield* Deferred.await(startReady);
        }),
        status: () => Effect.succeed({ authorizeUrl: null, callback: null, result: null }),
        complete: () => Effect.succeed({ authorizeUrl: null, callback: null, result: null }),
        cancel: (flowId) =>
          Effect.sync(() => {
            cancelledFlows.push(flowId);
          }),
      }),
    );
    await Effect.runPromise(Deferred.await(startStarted));
    assert.equal(relay.cancel(key), true);
    await Effect.runPromise(Deferred.succeed(startReady, { flowId: "flow-before-start" }));
    const beforeStartResult = await within(beforeStartPromise, "SignInRelayClient cancel before start");
    assert.deepEqual(beforeStartResult, { toolCount: 0, error: expectedCancelled });
    assert.deepEqual(cancelledFlows, ["flow-before-start"]);
    assert.equal(relay.cancel(key), false);

    const polled = await Effect.runPromise(Deferred.make<void>());
    const waitPromise = Effect.runPromise(
      relay.run(key, {
        start: Effect.succeed({ flowId: "flow-waiting" }),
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
    assert.equal(relay.cancel(key), true);
    const waitResult = await within(waitPromise, "SignInRelayClient cancel while waiting");
    assert.deepEqual(waitResult, { toolCount: 0, error: expectedCancelled });
    assert.deepEqual(cancelledFlows, ["flow-before-start", "flow-waiting"]);
    assert.equal(relay.cancel(key), false);

    const hostPageCancelled = await Effect.runPromise(Deferred.make<void>());
    const hostPageRelease = await Effect.runPromise(Deferred.make<void>());
    const hostPagePromise = Effect.runPromise(
      relay.run(key, {
        start: Effect.succeed({ flowId: "flow-host-page" }),
        status: () => Effect.fail(new Error("host only page")),
        complete: () => Effect.succeed({ authorizeUrl: null, callback: null, result: null }),
        cancel: () =>
          Effect.gen(function* () {
            yield* Deferred.succeed(hostPageCancelled, undefined);
            yield* Deferred.await(hostPageRelease);
          }),
      }),
    );
    await Effect.runPromise(Deferred.await(hostPageCancelled));
    assert.equal(relay.cancel(key), true);
    await Effect.runPromise(Deferred.succeed(hostPageRelease, undefined));
    assert.deepEqual(await within(hostPagePromise, "SignInRelayClient cancel on a host page"), {
      toolCount: 0,
      error: expectedCancelled,
    });
    steps.push({
      name: "SignInRelayClient.cancel returns mcpSignInCancelled before start, while waiting, and on a host page",
      passed: true,
    });
  } catch (error) {
    steps.push({
      name: "SignInRelayClient.cancel returns mcpSignInCancelled before start, while waiting, and on a host page",
      passed: false,
      error: error instanceof Error ? error.message : String(error),
    });
  }

  try {
    const { webMcpRelay }: WebMcpRelayModule = await import(WEB_MCP_RELAY_MODULE);
    const relay = webMcpRelay();

    const beforeCancelFlows: string[] = [];
    let releaseStart!: () => void;
    const startGate = new Promise<void>((resolve) => {
      releaseStart = resolve;
    });
    let markStartCalled!: () => void;
    const startCalled = new Promise<void>((resolve) => {
      markStartCalled = resolve;
    });
    const beforeRequest: TeamApiRequest = async (_method, path, decoder, body) => {
      if (path === SIGN_IN_RELAY_ROUTES.mcpStart) {
        markStartCalled();
        await startGate;
        return decoder({ flowId: "flow-web-before-start" });
      }
      if (path === SIGN_IN_RELAY_ROUTES.cancel) {
        if (typeof body === "object" && body !== null && "flowId" in body && typeof body.flowId === "string")
          beforeCancelFlows.push(body.flowId);
        return decoder({});
      }
      throw new Error(`unexpected ${path}`);
    };
    const webBeforePromise = relay.signIn(beforeRequest, mcpConfig);
    await startCalled;
    assert.equal(relay.cancel(mcpConfig.url), true);
    releaseStart();
    const webBeforeResult = await within(webBeforePromise, "webMcpRelay cancel before start");
    assert.deepEqual(webBeforeResult, { toolCount: 0, error: expectedCancelled });
    assert.deepEqual(beforeCancelFlows, ["flow-web-before-start"]);

    const waitCancelFlows: string[] = [];
    let markStatusCalled!: () => void;
    const statusCalled = new Promise<void>((resolve) => {
      markStatusCalled = resolve;
    });
    let failStatus!: () => void;
    const statusGate = new Promise<void>((resolve) => {
      failStatus = resolve;
    });
    const waitRequest: TeamApiRequest = async (_method, path, decoder, body) => {
      if (path === SIGN_IN_RELAY_ROUTES.mcpStart) return decoder({ flowId: "flow-web-waiting" });
      if (path === SIGN_IN_RELAY_ROUTES.status) {
        markStatusCalled();
        await statusGate;
        throw new Error("flow deleted");
      }
      if (path === SIGN_IN_RELAY_ROUTES.cancel) {
        if (typeof body === "object" && body !== null && "flowId" in body && typeof body.flowId === "string")
          waitCancelFlows.push(body.flowId);
        failStatus();
        return decoder({});
      }
      throw new Error(`unexpected ${path}`);
    };
    const webWaitPromise = relay.signIn(waitRequest, mcpConfig);
    await statusCalled;
    assert.equal(relay.cancel(mcpConfig.url), true);
    const webWaitResult = await within(webWaitPromise, "webMcpRelay cancel while waiting");
    assert.deepEqual(webWaitResult, { toolCount: 0, error: expectedCancelled });
    assert.deepEqual(waitCancelFlows, ["flow-web-waiting"]);

    const hostTabCancelled = Promise.withResolvers<void>();
    const hostTabRelease = Promise.withResolvers<void>();
    const hostTabRequest: TeamApiRequest = async (_method, path, decoder) => {
      if (path === SIGN_IN_RELAY_ROUTES.mcpStart) return decoder({ flowId: "flow-web-host-page" });
      if (path === SIGN_IN_RELAY_ROUTES.status)
        return decoder({ authorizeUrl: "http://127.0.0.1:9000/authorize", callback: null, result: null });
      if (path === SIGN_IN_RELAY_ROUTES.cancel) {
        hostTabCancelled.resolve();
        await hostTabRelease.promise;
        return decoder({});
      }
      throw new Error(`unexpected ${path}`);
    };
    const hostTabPromise = relay.signIn(hostTabRequest, mcpConfig);
    await hostTabCancelled.promise;
    assert.equal(relay.cancel(mcpConfig.url), true);
    hostTabRelease.resolve();
    assert.deepEqual(await within(hostTabPromise, "webMcpRelay cancel on a host page"), {
      toolCount: 0,
      error: expectedCancelled,
    });
    steps.push({
      name: "webMcpRelay.cancel returns mcpSignInCancelled and sends host cancel once before start, while waiting, and on a host page",
      passed: true,
    });
  } catch (error) {
    steps.push({
      name: "webMcpRelay.cancel returns mcpSignInCancelled and sends host cancel once before start, while waiting, and on a host page",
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
