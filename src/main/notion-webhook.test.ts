import { createHmac } from "node:crypto";
import { createServer } from "node:http";
import type { EventFilter, EventRoutineOwner } from "@openbot/contracts/ipc-events";
import { decodeNotionWebhookVerificationState } from "@openbot/contracts/ipc-events";
import { decodeSignalServerMessage } from "@openbot/contracts/signal-protocol/decode";
import {
  NOTION_VERIFY_SIGNATURE,
  NOTION_WEBHOOK_FORMAT,
  URL_TOKEN_WEBHOOK_FORMAT,
} from "@openbot/contracts/signal-protocol/webhook-route";
import { EVENTS_CAPABILITY } from "@openbot/contracts/team-protocol/events-v1";
import { WEBHOOK_NOTION_ROUTES } from "@openbot/contracts/team-protocol/webhook-notion-v1";
import { Effect } from "effect";
import { describe, expect, it } from "vitest";
import type { OwnedRoutineRecord, ReceivedWebhookEvent } from "../backend/routine-store";
import { webhookMismatch } from "../backend/webhook-trigger";
import { type HostEventRoutines, HostEventsService, type HostWebhookRelay } from "./host-events-service";
import type { SecretCipher } from "./provider-credential-store";
import type { TeamApiRequestContext } from "./team-api/request-context";
import { routeEvents } from "./team-api/route-events";
import { verifyNotionWebhookSignature, webhookUrlToken } from "./webhook-security";

function notionSignature(secret: string, body: Uint8Array): string {
  return `sha256=${createHmac("sha256", secret).update(body).digest("hex")}`;
}

function makeFixture(filters: EventFilter[] = []) {
  const owner: EventRoutineOwner = { kind: "agent", id: "agent-1" };
  const routineId = "routine-1";
  const routeId = "route-1";
  const initialSecret = "whsec_initial_secret_value_for_testing_1234567890";
  let storedCiphertext = Buffer.from(initialSecret, "utf8").toString("base64");
  const receivedEvents: ReceivedWebhookEvent[] = [];
  const seenDeliveries = new Set<string>();
  const now = new Date().toISOString();
  const routine: OwnedRoutineRecord = {
    id: routineId,
    ownerId: owner.id,
    name: "Notion comments",
    instruction: "Reply to Notion comment",
    active: true,
    timezone: "UTC",
    trigger: {
      kind: "webhook",
      routeId,
      url: `https://hooks.openbot.run/v1/webhooks/${routeId}`,
      eventType: "comment.created",
      filters,
      createdAt: now,
      updatedAt: now,
    },
    createdAt: now,
    updatedAt: now,
  };
  const cipher: SecretCipher = {
    encrypt: (value) => Buffer.from(value, "utf8"),
    decrypt: (value) => value.toString("utf8"),
  };
  const relay: HostWebhookRelay = {
    connected: () => true,
    removed: () => false,
    connectAgain: () => Effect.void,
    setEnabled: () => undefined,
    setAccountActive: () => undefined,
    refresh: () => undefined,
    ensureHost: () => Effect.void,
    registerRoute: (id) => Effect.succeed(`https://hooks.openbot.run/v1/webhooks/${id}`),
    revokeRoute: () => Effect.void,
  };
  const routeRecord = () => ({
    routeId,
    routineId,
    owner,
    secretCiphertext: storedCiphertext,
    url: routine.trigger.kind === "webhook" ? routine.trigger.url : null,
  });
  const routines: HostEventRoutines = {
    ownerExists: () => true,
    list: () => [routine],
    get: (_owner, id) => (id === routineId ? routine : null),
    save: () => routine,
    delete: () => Effect.void,
    test: () => Effect.void,
    listRuns: () => [],
    changed: () => undefined,
    receiveWebhook: (_owner, id, event) => {
      if (id !== routineId) return Effect.succeed({ kind: "gone" });
      if (seenDeliveries.has(event.deliveryId)) return Effect.succeed({ kind: "duplicate" });
      seenDeliveries.add(event.deliveryId);
      const mismatch = webhookMismatch(
        { eventType: routine.trigger.kind === "webhook" ? routine.trigger.eventType : null, filters },
        { type: event.eventType, alternateType: event.alternateEventType, data: event.data },
      );
      if (mismatch) return Effect.succeed({ kind: "ignored", reason: mismatch });
      receivedEvents.push(event);
      return Effect.succeed({ kind: "started", run: { id: `run-${receivedEvents.length}` } });
    },
    routes: {
      list: () => [routeRecord()],
      find: (id) => (id === routeId ? routeRecord() : null),
      rotateSecret: (_owner, id, next) => {
        if (id === routineId) storedCiphertext = next;
      },
      pendingRevocations: () => [],
      clearRevocation: () => undefined,
      replaceRouteId: () => null,
      setUrl: () => undefined,
      hasWorkflowRoute: () => false,
      rotateWorkflowSecret: () => false,
      listReceipts: () => [],
    },
  };

  const service = new HostEventsService({
    routines,
    cipher,
    relay,
    accountPrincipal: () => "user-1",
  });
  return {
    service,
    owner,
    routineId,
    routeId,
    initialSecret,
    receivedEvents,
    currentSecret: () => Buffer.from(storedCiphertext, "base64").toString("utf8"),
  };
}

describe("Notion webhook verification and delivery", () => {
  it("verifies valid X-Notion-Signature HMAC-SHA256 digests and rejects tampering", () => {
    const secret = "secret_notion_token_abcdefghij123456";
    const body = new TextEncoder().encode(JSON.stringify({ id: "evt-1", type: "comment.created" }));
    const input = { timestamp: String(Math.floor(Date.now() / 1000)), deliveryId: "del-1", body };
    const sig = notionSignature(secret, body);
    expect(() => verifyNotionWebhookSignature(secret, input, sig)).not.toThrow();
    expect(() => verifyNotionWebhookSignature(secret, input, `sha256=${"0".repeat(64)}`)).toThrow();
    expect(() =>
      verifyNotionWebhookSignature(secret, { ...input, body: new TextEncoder().encode("{}") }, sig),
    ).toThrow();
  });

  it("decodes Signal webhook-delivery frames for signed and verification Notion requests", () => {
    const bodyBase64 = Buffer.from(JSON.stringify({ verification_token: "secret_notion_1234567890" })).toString(
      "base64",
    );
    const verifyMsg = decodeSignalServerMessage({
      type: "webhook-delivery",
      version: 1,
      requestId: "req-1",
      routeId: "route-1",
      timestamp: "1735488000",
      deliveryId: "del-1",
      signature: NOTION_VERIFY_SIGNATURE,
      bodyBase64,
      format: NOTION_WEBHOOK_FORMAT,
    });
    expect(verifyMsg?.type).toBe("webhook-delivery");

    const signedMsg = decodeSignalServerMessage({
      type: "webhook-delivery",
      version: 1,
      requestId: "req-2",
      routeId: "route-1",
      timestamp: "1735488000",
      deliveryId: "del-2",
      signature: `sha256=${"a".repeat(64)}`,
      bodyBase64,
      format: NOTION_WEBHOOK_FORMAT,
    });
    expect(signedMsg?.type).toBe("webhook-delivery");
  });

  it("refuses unarmed Notion verification handshakes and accepts one-shot armed verification", async () => {
    const fixture = makeFixture([{ pointer: "/authors/0/type", value: "person" }]);
    const ref = { id: fixture.routineId, owner: fixture.owner };
    const token = "secret_notion_verification_token_9876543210";
    const verifyBody = new TextEncoder().encode(JSON.stringify({ verification_token: token }));
    const verifyDelivery = {
      routeId: fixture.routeId,
      timestamp: String(Math.floor(Date.now() / 1000)),
      deliveryId: "verify-1",
      signature: NOTION_VERIFY_SIGNATURE,
      body: verifyBody,
      format: NOTION_WEBHOOK_FORMAT,
    } as const;

    const unarmed = await Effect.runPromise(fixture.service.receive(verifyDelivery));
    expect(unarmed.status).toBe(401);
    expect(fixture.currentSecret()).toBe(fixture.initialSecret);

    const started = await Effect.runPromise(fixture.service.verifyNotionWebhook({ ...ref, action: "start" }));
    expect(started.state).toBe("waiting");

    const verified = await Effect.runPromise(fixture.service.receive(verifyDelivery));
    expect(verified.status).toBe(200);
    expect(fixture.currentSecret()).toBe(token);
    expect(fixture.receivedEvents).toHaveLength(0);

    const polled = await Effect.runPromise(fixture.service.verifyNotionWebhook({ ...ref, action: "poll" }));
    expect(polled).toEqual({ state: "ready", token });

    const replay = await Effect.runPromise(
      fixture.service.receive({
        ...verifyDelivery,
        deliveryId: "verify-2",
        body: new TextEncoder().encode(JSON.stringify({ verification_token: "secret_attacker_override_1234567890" })),
      }),
    );
    expect(replay.status).toBe(401);
    expect(fixture.currentSecret()).toBe(token);

    const personComment = {
      id: "notion-evt-1",
      timestamp: "2026-12-29T17:00:00.000Z",
      type: "comment.created",
      authors: [{ id: "user-1", type: "person" }],
      entity: { id: "comment-1", type: "comment" },
      data: { page_id: "page-1" },
    };
    const commentBody = new TextEncoder().encode(JSON.stringify(personComment));
    const delivered = await Effect.runPromise(
      fixture.service.receive({
        routeId: fixture.routeId,
        timestamp: String(Math.floor(Date.now() / 1000)),
        deliveryId: "relay-1",
        signature: notionSignature(token, commentBody),
        body: commentBody,
        format: NOTION_WEBHOOK_FORMAT,
      }),
    );
    expect(delivered.status).toBe(202);
    expect(fixture.receivedEvents).toHaveLength(1);
    expect(fixture.receivedEvents[0]?.deliveryId).toBe("notion-evt-1");
    expect(fixture.receivedEvents[0]?.eventType).toBe("comment.created");
    expect(fixture.receivedEvents[0]?.occurredAt).toBe("2026-12-29T17:00:00.000Z");

    const duplicate = await Effect.runPromise(
      fixture.service.receive({
        routeId: fixture.routeId,
        timestamp: String(Math.floor(Date.now() / 1000)),
        deliveryId: "relay-2",
        signature: notionSignature(token, commentBody),
        body: commentBody,
        format: NOTION_WEBHOOK_FORMAT,
      }),
    );
    expect(duplicate.status).toBe(200);
    expect(fixture.receivedEvents).toHaveLength(1);

    const botCommentBody = new TextEncoder().encode(
      JSON.stringify({ ...personComment, id: "notion-evt-2", authors: [{ id: "bot-1", type: "bot" }] }),
    );
    const botReply = await Effect.runPromise(
      fixture.service.receive({
        routeId: fixture.routeId,
        timestamp: String(Math.floor(Date.now() / 1000)),
        deliveryId: "relay-3",
        signature: notionSignature(token, botCommentBody),
        body: botCommentBody,
        format: NOTION_WEBHOOK_FORMAT,
      }),
    );
    expect(botReply.status).toBe(202);
    expect(fixture.receivedEvents).toHaveLength(1);

    const cancelled = await Effect.runPromise(fixture.service.verifyNotionWebhook({ ...ref, action: "cancel" }));
    expect(cancelled).toEqual({ state: "idle" });
    const afterCancel = await Effect.runPromise(fixture.service.verifyNotionWebhook({ ...ref, action: "poll" }));
    expect(afterCancel).toEqual({ state: "idle" });
  });

  it("never passes Notion verification_token payloads to agents on url-token routes", async () => {
    const fixture = makeFixture();
    const ref = { id: fixture.routineId, owner: fixture.owner };
    const token = "secret_notion_url_token_mode_1234567890";
    const body = new TextEncoder().encode(JSON.stringify({ verification_token: token }));
    const urlToken = webhookUrlToken(fixture.initialSecret);

    await Effect.runPromise(fixture.service.verifyNotionWebhook({ ...ref, action: "start" }));
    const result = await Effect.runPromise(
      fixture.service.receive({
        routeId: fixture.routeId,
        timestamp: String(Math.floor(Date.now() / 1000)),
        deliveryId: "url-verify-1",
        signature: urlToken,
        body,
        format: URL_TOKEN_WEBHOOK_FORMAT,
      }),
    );
    expect(result.status).toBe(200);
    expect(fixture.receivedEvents).toHaveLength(0);
    expect(fixture.currentSecret()).toBe(fixture.initialSecret);
    expect(await Effect.runPromise(fixture.service.verifyNotionWebhook({ ...ref, action: "poll" }))).toEqual({
      state: "ready",
      token,
    });
  });

  it("serves POST /v1/admin/events/routines/notion-verify through Team API when events-v1 is active without client-side webhook-notion-v1", async () => {
    const fixture = makeFixture();
    const requestPayload = JSON.stringify({ id: fixture.routineId, owner: fixture.owner, action: "start" });
    let capabilities = new Set<string>();
    const server = createServer((request, response) => {
      const context: TeamApiRequestContext = {
        request,
        response,
        method: request.method ?? "POST",
        url: new URL(request.url ?? "/", "http://127.0.0.1"),
        protocol: 10,
        capabilities,
        member: {
          id: "admin-1",
          name: "Owner",
          username: "owner",
          email: null,
          role: "owner",
          createdAt: new Date().toISOString(),
          disabled: false,
        },
        token: "token",
        sessionId: "session-1",
        sessionExpiresAt: new Date(Date.now() + 60_000).toISOString(),
        fromChrome: false,
        sentMessage: () => undefined,
        agentLevel: () => "manage",
        json: (status, value) => {
          response.writeHead(status, { "content-type": "application/json" });
          response.end(JSON.stringify(value));
          return "handled";
        },
        empty: (status) => {
          response.writeHead(status);
          response.end();
          return "handled";
        },
      };
      void routeEvents(context, { events: fixture.service }).catch(() => {
        response.writeHead(400);
        response.end();
      });
    });
    await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", () => resolve()));
    try {
      const address = server.address();
      if (!address || typeof address === "string") throw new Error("Missing test server port");
      const url = `http://127.0.0.1:${address.port}${WEBHOOK_NOTION_ROUTES.verify}`;

      const rejected = await fetch(url, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: requestPayload,
      });
      expect(rejected.status).toBe(400);

      capabilities = new Set([EVENTS_CAPABILITY]);
      const accepted = await fetch(url, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: requestPayload,
      });
      expect(accepted.status).toBe(200);
      const decoded = decodeNotionWebhookVerificationState(await accepted.json());
      expect(decoded.state).toBe("waiting");
    } finally {
      await new Promise<void>((resolve) => server.close(() => resolve()));
    }
  });
});
