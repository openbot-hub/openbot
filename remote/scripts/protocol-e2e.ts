import { strict as assert } from "node:assert";
import { generateKeyPairSync, randomUUID } from "node:crypto";
import { mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { createStoredHostGrantKeyPair } from "@openbot/contracts/host-grant";
import { decodeSignalServerMessage } from "@openbot/contracts/signal-protocol/decode";
import { DISCORD_ROUTE_AUDIENCE } from "@openbot/contracts/signal-protocol/discord-route";
import type { QueuedSignalMessage } from "@openbot/contracts/signal-protocol/ingress-queue";
import type { SignalClientMessage } from "@openbot/contracts/signal-protocol/messages";
import { SLACK_ROUTE_AUDIENCE } from "@openbot/contracts/signal-protocol/slack-route";
import {
  TELEGRAM_FILES_PATH,
  TELEGRAM_ROUTE_AUDIENCE,
  TELEGRAM_UPLOADS_PATH,
} from "@openbot/contracts/signal-protocol/telegram-route";
import { REMOTE_TICKET_AUDIENCE, type RemoteTicketClaims } from "@openbot/contracts/signal-protocol/ticket";
import { WEBHOOK_ROUTE_AUDIENCE } from "@openbot/contracts/signal-protocol/webhook-route";
import { Effect, Layer, ManagedRuntime } from "effect";
import { exportJWK, type JWTPayload, SignJWT } from "jose";
import { createRemoteCommandMailbox, decodeRemoteTeamCommand } from "../../packages/team-client/src/remote-peer";
import { encodeTeamWebRtcPayload, TeamWebRtcPayloadDecoder } from "../../packages/team-client/src/webrtc-framing";
import { createRemoteApiApp } from "../api/src/app";
import { AuthEventJournal } from "../api/src/auth-event-journal";
import { readRemoteApiConfig } from "../api/src/config";
import { decodeDiscordApiRequest } from "../api/src/discord-api";
import { SignalEntry } from "../api/src/entry";
import { IngressForward } from "../api/src/ingress-forward";
import { IngressQueue, queueRouteKey } from "../api/src/ingress-queue";
import { SignalService, SignalTokens } from "../api/src/signal-service";
import { sealSnapshotInTurns, writeSnapshotFile } from "../api/src/state-snapshot";
import { TelegramBotApi } from "../api/src/telegram";
import { RemoteTokenError, RemoteTokenService, TelegramFileTokens } from "../api/src/tokens";
import { TurnRelays } from "../api/src/turn-relays";

const OUT = resolve(import.meta.dirname, "../../.openbot-build/remote-protocol-e2e");
const checks: Array<{ name: string; passed: boolean; error?: string }> = [];

function check(name: string, run: () => void | Promise<void>): Promise<void> {
  return Promise.resolve()
    .then(run)
    .then(
      () => {
        checks.push({ name, passed: true });
      },
      (error: unknown) => {
        checks.push({ name, passed: false, error: error instanceof Error ? error.message : String(error) });
      },
    );
}

function claim(role: RemoteTicketClaims["role"], jti: string): RemoteTicketClaims {
  const now = Math.floor(Date.now() / 1_000);
  return {
    aud: "openbot-remote",
    jti,
    sessionId: `session-${jti}`,
    hostId: "host-protocol-e2e",
    userId: `user-${jti}`,
    membershipId: `membership-${jti}`,
    role,
    authEpoch: 1,
    protocolMinimum: 2,
    protocolMaximum: 2,
    sessionExpiresAt: now + 3_600,
    iat: now,
    exp: now + 3_600,
  };
}

class FakeSocket {
  readonly frames: string[] = [];
  closed: { code: number; reason: string } | null = null;

  constructor(
    readonly id: string,
    readonly ip = "127.0.0.1",
  ) {}

  send(message: string): void {
    this.frames.push(message);
  }

  ping(): void {}

  bufferedBytes(): number {
    return 0;
  }

  close(code: number, reason: string): void {
    this.closed = { code, reason };
  }
}

const tokens = {
  verifyTicket: (token: string) => {
    if (token === "bad") return Effect.fail(new RemoteTokenError({ message: "invalid" }));
    if (token.startsWith("host-ticket")) return Effect.succeed(claim("host", token));
    if (token === "member-ticket") return Effect.succeed(claim("member", "member-ticket"));
    if (token.startsWith("peer-ticket"))
      return Effect.succeed({ ...claim("peer", token), peerHostId: "host-protocol-e2e-peer" });
    return Effect.fail(new RemoteTokenError({ message: "invalid" }));
  },
  verifyResumeToken: () => Effect.fail(new RemoteTokenError({ message: "invalid" })),
  validateClaims: () => Effect.succeed(true),
  issueResumeToken: (claims: RemoteTicketClaims) => Effect.succeed(`resume-${claims.jti}`),
  iceServers: () => [{ urls: "stun:127.0.0.1:3478" }],
};

const signal = new SignalService(tokens, 4);
const receive = (socket: FakeSocket, message: unknown) =>
  Effect.runPromise(signal.receive(socket, JSON.stringify(message)).pipe(Effect.provide(signal.dependencies)));

await check("Signal rejects an unauthenticated message", async () => {
  const socket = new FakeSocket("invalid");
  signal.connect(socket);
  await receive(socket, { type: "invalid" });
  assert.equal(socket.closed?.code, 1003);
});

await check("Signal authenticates a host and a member and refuses a used member ticket", async () => {
  const host = new FakeSocket("host");
  signal.connect(host);
  await receive(host, { type: "hello", version: 1, peer: "host", token: "host-ticket" });
  assert.equal(JSON.parse(host.frames[0] ?? "{}").type, "ready");
  const member = new FakeSocket("member");
  signal.connect(member);
  await receive(member, { type: "hello", version: 1, peer: "client", token: "member-ticket" });
  assert.equal(JSON.parse(member.frames[0] ?? "{}").type, "ready");
  assert.equal(JSON.parse(host.frames[1] ?? "{}").type, "peer-ready");
  await Effect.runPromise(signal.disconnect(member).pipe(Effect.provide(signal.dependencies)));
  const replacement = new FakeSocket("replacement");
  signal.connect(replacement);
  await receive(replacement, { type: "hello", version: 1, peer: "client", token: "member-ticket" });
  assert.equal(replacement.closed?.code, 1008);
});

await check("Signal connects a server peer only to a host that accepts server peers", async () => {
  const peerSignal = new SignalService(tokens, 4);
  const receivePeer = (socket: FakeSocket, message: unknown) =>
    Effect.runPromise(
      peerSignal.receive(socket, JSON.stringify(message)).pipe(Effect.provide(peerSignal.dependencies)),
    );
  const oldHost = new FakeSocket("old-host");
  peerSignal.connect(oldHost);
  await receivePeer(oldHost, { type: "hello", version: 1, peer: "host", token: "host-ticket" });
  const refused = new FakeSocket("peer-refused");
  peerSignal.connect(refused);
  await receivePeer(refused, { type: "hello", version: 1, peer: "client", token: "peer-ticket-refused" });
  assert.equal(refused.closed?.code, 1013);
  assert.equal(oldHost.frames.length, 1);
  await Effect.runPromise(peerSignal.disconnect(oldHost).pipe(Effect.provide(peerSignal.dependencies)));
  const host = new FakeSocket("peer-host");
  peerSignal.connect(host);
  await receivePeer(host, {
    type: "hello",
    version: 1,
    peer: "host",
    token: "host-ticket-peers",
    multiplex: true,
    peerClients: true,
  });
  const peer = new FakeSocket("peer-client");
  peerSignal.connect(peer);
  await receivePeer(peer, { type: "hello", version: 1, peer: "client", token: "peer-ticket-accepted" });
  assert.equal(JSON.parse(peer.frames[0] ?? "{}").type, "ready");
  const ready = JSON.parse(host.frames[1] ?? "{}");
  assert.equal(ready.type, "peer-ready");
  assert.equal(ready.role, "peer");
  const peerAsHost = new FakeSocket("peer-as-host");
  peerSignal.connect(peerAsHost);
  await receivePeer(peerAsHost, { type: "hello", version: 1, peer: "host", token: "peer-ticket-host" });
  assert.equal(peerAsHost.closed?.code, 1008);
  peerSignal.close();
});

await check("Ingress queue keeps each message and seals each delivery", async () => {
  const keyPair = await createStoredHostGrantKeyPair();
  const queue = new IngressQueue(() => Effect.succeed({ hostId: "host", state: "starting" }));
  queue.rememberKey("host", keyPair.publicKey);
  const route = { platform: "telegram", botId: "1", chatId: "2" } as const;
  const message = (bodyBase64: string): QueuedSignalMessage => ({
    type: "telegram-delivery",
    version: 1 as const,
    botId: "1",
    chatId: "2",
    bodyBase64,
  });
  assert.equal(
    await Effect.runPromise(queue.keep("host", route, queueRouteKey("telegram", "1:2"), message("one"))),
    "queued",
  );
  assert.equal(
    await Effect.runPromise(queue.keep("host", route, queueRouteKey("telegram", "1:2"), message("two"))),
    "queued",
  );
  const frames = queue.take("host", "socket", () => true);
  assert.equal(frames.length, 2);
  assert.notEqual(frames[0]?.sealed, frames[1]?.sealed);
  queue.acknowledge("host", frames[0]?.id ?? "");
  queue.acknowledge("host", frames[1]?.id ?? "");
  queue.close();
});

await check("A queue handover keeps a delivery that is not sealed yet for the next handover", async () => {
  const keyPair = await createStoredHostGrantKeyPair();
  const queue = new IngressQueue(() => Effect.succeed({ hostId: "host", state: "starting" }));
  queue.rememberKey("host", keyPair.publicKey);
  const kept = Effect.runPromise(
    queue.keep("host", { platform: "telegram", botId: "1", chatId: "2" }, queueRouteKey("telegram", "1:2"), {
      type: "telegram-delivery",
      version: 1,
      botId: "1",
      chatId: "2",
      bodyBase64: "one",
    }),
  );
  assert.equal(queue.sealing, true);
  assert.equal(queue.handOver().entries.length, 0);
  assert.equal(await kept, "queued");
  assert.equal(queue.sealing, false);
  assert.equal(queue.handOver().entries.length, 1);
  assert.equal(queue.handOver().entries.length, 0);
  queue.close();
});

await check("Team framing rejects malformed fragments and decodes ordered fragments", () => {
  const payload = JSON.stringify({ type: "request", value: "x".repeat(2_000) });
  const frames = encodeTeamWebRtcPayload(payload, 256, 7);
  const decoder = new TeamWebRtcPayloadDecoder();
  let result: string | ArrayBuffer | undefined;
  for (const frame of frames) result = decoder.push(frame);
  assert.equal(result, payload);
  const malformed = new Uint8Array(17);
  assert.throws(() => new TeamWebRtcPayloadDecoder().push(malformed.buffer));
});

await check("Team command decoding ignores unknown optional fields and rejects malformed bodies", () => {
  const decoded = decodeRemoteTeamCommand({
    id: "request-1",
    type: "request",
    method: "POST",
    path: "/v1/test",
    body: { known: true },
    futureField: "ignored",
  });
  assert.equal(decoded.command?.type, "request");
  assert.equal(
    decodeRemoteTeamCommand({
      id: "request-2",
      type: "request",
      method: "POST",
      path: "/v1/test",
      body: { bad: Symbol() },
    }).command,
    null,
  );
});

await check("Team mailbox resolves pending requests on disconnect", async () => {
  const mailbox = createRemoteCommandMailbox(() => undefined);
  const result = mailbox.send({ id: "request-1", type: "request", method: "GET", path: "/", body: null });
  void mailbox.send({ id: "disconnect", type: "disconnect" });
  const answer = await result;
  assert.equal(answer.ok, false);
  assert.deepEqual(
    mailbox.outstanding().map((command) => command.id),
    ["disconnect"],
  );
  mailbox.dispose();
  assert.equal(mailbox.outstanding().length, 0);
});

function makeTestSocket(id: string, ip = "127.0.0.1") {
  const sent: string[] = [];
  const waiters = new Set<() => void>();
  let closed: { code?: number; reason?: string } | null = null;
  const socket = {
    id,
    ip,
    bufferedBytes() {
      return 0;
    },
    ping() {},
    send(payload: string) {
      sent.push(payload);
      for (const wake of waiters) wake();
    },
    close(code?: number, reason?: string) {
      closed = { code, reason };
      for (const wake of waiters) wake();
    },
  };
  const waitForSent = (match: (payload: string) => boolean, timeoutMs = 5_000): Promise<string> => {
    const existing = sent.find(match);
    if (existing !== undefined) return Promise.resolve(existing);
    return new Promise((resolveSent, rejectSent) => {
      const timer = setTimeout(() => {
        waiters.delete(checkSent);
        rejectSent(new Error("Timed out waiting for Signal socket message."));
      }, timeoutMs);
      const checkSent = () => {
        const found = sent.find(match);
        if (found === undefined) return;
        clearTimeout(timer);
        waiters.delete(checkSent);
        resolveSent(found);
      };
      waiters.add(checkSent);
    });
  };
  return { socket, sent, closed: () => closed, waitForSent };
}

async function makeSigningFixture(signalId: string, sessionSecret = "f".repeat(48)) {
  const { privateKey, publicKey } = generateKeyPairSync("ec", { namedCurve: "P-256" });
  const jwk = await exportJWK(publicKey);
  jwk.kid = "audit-key";
  jwk.alg = "ES256";
  const jwks = JSON.stringify({ keys: [jwk] });
  const tokens = new RemoteTokenService(
    {
      ticketJwks: jwks,
      ticketJwksUrl: null,
      sessionSecret,
      turnSecret: "t".repeat(48),
      turnPort: 3478,
      turnTlsPort: 5349,
      signalId,
    },
    () => Effect.succeed(true),
    {
      turnHost: () => "turn.example",
      validateSlackRoute: (_hostId, teams) => Effect.succeed(teams.map((t) => t.id)),
      validateTelegramRoute: (_hostId, chats) => Effect.succeed(chats),
      linkTelegramChat: () => Effect.fail(new RemoteTokenError({ message: "unused" })),
      validateDiscordRoute: (_hostId, guilds) => Effect.succeed(guilds.map((g) => g.id)),
      validateWebhookRoute: (_hostId, routes) => Effect.succeed(routes.map((r) => r.id)),
    },
  );
  const sign = (payload: JWTPayload, aud: string, iat: number, exp: number) =>
    new SignJWT(payload)
      .setProtectedHeader({ alg: "ES256", kid: "audit-key", typ: "JWT" })
      .setAudience(aud)
      .setIssuedAt(iat)
      .setExpirationTime(exp)
      .sign(privateKey);
  return { jwks, sessionSecret, tokens, sign };
}

await check("Webhook route floors hash route IDs in snapshots and accept legacy raw floors", async () => {
  const { sessionSecret, tokens, sign } = await makeSigningFixture("sig-floor");
  const service = new SignalService(tokens, 16, 16, 200, { webhookFloorSecret: sessionSecret });
  const runtime = ManagedRuntime.make(Layer.succeed(SignalTokens, tokens));
  const now = Math.floor(Date.now() / 1_000);
  const hostTicket = await sign(
    {
      jti: randomUUID(),
      sessionId: "sess-floor-1",
      hostId: "host-floor-1",
      userId: "user-floor-1",
      membershipId: "mem-floor-1",
      role: "host",
      authEpoch: 1,
      protocolMinimum: 2,
      protocolMaximum: 2,
      sessionExpiresAt: now + 3_600,
    },
    REMOTE_TICKET_AUDIENCE,
    now,
    now + 300,
  );
  const secretRouteId = "mcp-secret-route-id-floor";
  const webhookRoute = await sign(
    { hid: "host-floor-1", routes: [{ id: secretRouteId, linkedAt: now }] },
    WEBHOOK_ROUTE_AUDIENCE,
    now,
    now + 300,
  );
  const peer = makeTestSocket("s-floor-1");
  service.connect(peer.socket);
  const effect = service.dispatchRaw(
    peer.socket,
    JSON.stringify({ type: "hello", version: 1, peer: "ingress", token: hostTicket, webhookRoute }),
  );
  if (effect) await runtime.runPromise(effect);
  const dir = mkdtempSync(join(tmpdir(), "signal-floor-"));
  try {
    const chunks = await sealSnapshotInTurns(
      {
        version: 1,
        signalId: "sig-floor",
        writtenAt: Date.now(),
        lastAuthEventAt: null,
        ticketCutoff: now - 10,
        routeCutoff: now - 10,
        trusted: tokens.exportTrustedResumeTokenIterable(),
        refusals: service.exportRefusals(),
      },
      sessionSecret,
    );
    await Effect.runPromise(writeSnapshotFile(dir, chunks));
    const snapshotText = readFileSync(join(dir, "signal-state.json"), "utf8");
    assert.equal(snapshotText.includes(secretRouteId), false);
    assert.equal(
      service.exportRefusals().webhookRouteFloors.every(([key]) => key.startsWith("h:")),
      true,
    );
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
  const upgraded = new SignalService(tokens, 16, 16, 200, { webhookFloorSecret: sessionSecret });
  for (const _ of upgraded.importRefusalSteps([
    {
      usedTicketIds: [],
      revokedEpochs: [],
      revokedSessions: [],
      endedHostSessions: [],
      slackRouteFloors: [],
      telegramRouteFloors: [],
      discordRouteFloors: [],
      webhookRouteFloors: [[secretRouteId, now + 10]],
    },
  ])) {
  }
  const staleTicket = await sign(
    {
      jti: randomUUID(),
      sessionId: "sess-floor-2",
      hostId: "host-floor-1",
      userId: "user-floor-1",
      membershipId: "mem-floor-1",
      role: "host",
      authEpoch: 1,
      protocolMinimum: 2,
      protocolMaximum: 2,
      sessionExpiresAt: now + 3_600,
    },
    REMOTE_TICKET_AUDIENCE,
    now,
    now + 300,
  );
  const peer2 = makeTestSocket("s-floor-2");
  upgraded.connect(peer2.socket);
  const effect2 = upgraded.dispatchRaw(
    peer2.socket,
    JSON.stringify({ type: "hello", version: 1, peer: "ingress", token: staleTicket, webhookRoute }),
  );
  if (effect2) await runtime.runPromise(effect2);
  assert.equal(upgraded.holdsWebhookRoute(secretRouteId), false);
  service.close();
  upgraded.close();
  await runtime.dispose();
});

function makeTestAppOptions(sessionSecret: string) {
  return {
    handoff: {
      linked: () => false,
      isOld: () => false,
      forwarded: () => false,
      address: () => null,
      forward: async () => null,
      discordCall: async () => null,
      authEvent: async () => false,
    },
    ingressForward: new IngressForward(sessionSecret, false),
    authEventApplied: () => {},
    slackWorkspaceRemoved: () => Effect.void,
    authEventStore: null,
  };
}

await check("Membership revocations, imported refusals, turn-refresh, and trusted resume cache hold", async () => {
  const { tokens, sign } = await makeSigningFixture("sig-revoke");
  const service = new SignalService(tokens, 16, 16, 200);
  const runtime = ManagedRuntime.make(Layer.succeed(SignalTokens, tokens));
  const now = Math.floor(Date.now() / 1_000);
  const send = async (
    peer: ReturnType<typeof makeTestSocket>,
    message: Record<string, string | number | boolean | null>,
  ) => {
    const effect = service.dispatchRaw(peer.socket, JSON.stringify(message));
    if (effect) await runtime.runPromise(effect);
  };
  const hostTicket = await sign(
    {
      jti: randomUUID(),
      sessionId: "sess-rev-host",
      hostId: "host-rev",
      userId: "user-host",
      membershipId: "mem-host",
      role: "host",
      authEpoch: 1,
      protocolMinimum: 2,
      protocolMaximum: 2,
      sessionExpiresAt: now + 3_600,
    },
    REMOTE_TICKET_AUDIENCE,
    now,
    now + 300,
  );
  const hostPeer = makeTestSocket("rev-host");
  service.connect(hostPeer.socket);
  await send(hostPeer, { type: "hello", version: 1, peer: "host", token: hostTicket, multiplex: true });

  const memberTicket = await sign(
    {
      jti: randomUUID(),
      sessionId: "sess-rev-client",
      hostId: "host-rev",
      userId: "user-member",
      membershipId: "mem-rev",
      role: "member",
      authEpoch: 1,
      protocolMinimum: 2,
      protocolMaximum: 2,
      sessionExpiresAt: now + 3_600,
    },
    REMOTE_TICKET_AUDIENCE,
    now - 100,
    now + 300,
  );
  const c1 = makeTestSocket("rev-c1");
  service.connect(c1.socket);
  await send(c1, { type: "hello", version: 1, peer: "client", token: memberTicket });
  const r1: string = JSON.parse(c1.sent.find((text) => text.includes('"ready"')) ?? "{}").resumeToken;
  const d1 = service.disconnectSyncOrEffect(c1.socket, 1000);
  if (d1) await runtime.runPromise(d1);

  const c2 = makeTestSocket("rev-c2");
  service.connect(c2.socket);
  await send(c2, { type: "hello", version: 1, peer: "client", token: r1 });
  const r2: string = JSON.parse(c2.sent.find((text) => text.includes('"ready"')) ?? "{}").resumeToken;

  service.revokeMembership("host-rev", "mem-rev", now - 50);
  assert.equal(c2.closed()?.code, 1008);
  assert.equal(tokens.verifyTrustedResumeSync(r2), "async");

  c2.sent.length = 0;
  await send(c2, { type: "turn-refresh", version: 1, connectionId: null });
  assert.equal(
    c2.sent.some((text) => text.includes('"session_revoked"')),
    true,
  );

  const c3 = makeTestSocket("rev-c3");
  service.connect(c3.socket);
  await send(c3, { type: "hello", version: 1, peer: "client", token: r2 });
  assert.equal(c3.closed()?.code, 1008);

  const trustedBefore = [...tokens.exportTrustedResumeTokenIterable()].length;
  const badTicket = await sign(
    {
      jti: randomUUID(),
      sessionId: "sess-rev-client",
      hostId: "host-rev",
      userId: "user-member",
      membershipId: "mem-rev",
      role: "member",
      authEpoch: 1,
      protocolMinimum: 2,
      protocolMaximum: 2,
      sessionExpiresAt: now + 3_600,
    },
    REMOTE_TICKET_AUDIENCE,
    now - 100,
    now + 300,
  );
  const badPeer = makeTestSocket("rev-bad");
  service.connect(badPeer.socket);
  await send(badPeer, { type: "hello", version: 1, peer: "client", token: badTicket });
  assert.equal([...tokens.exportTrustedResumeTokenIterable()].length, trustedBefore);

  const impTicket = await sign(
    {
      jti: randomUUID(),
      sessionId: "sess-imp",
      hostId: "host-rev",
      userId: "user-imp",
      membershipId: "mem-imp",
      role: "member",
      authEpoch: 1,
      protocolMinimum: 2,
      protocolMaximum: 2,
      sessionExpiresAt: now + 3_600,
    },
    REMOTE_TICKET_AUDIENCE,
    now,
    now + 300,
  );
  const impPeer = makeTestSocket("rev-imp");
  service.connect(impPeer.socket);
  await send(impPeer, { type: "hello", version: 1, peer: "client", token: impTicket });
  hostPeer.sent.length = 0;
  for (const _ of service.importRefusalSteps([
    {
      usedTicketIds: [],
      revokedEpochs: [],
      revokedSessions: [["sess-imp", now + 3_600]],
      endedHostSessions: [["host-rev", [["sess-imp", now + 3_600]]]],
      slackRouteFloors: [],
      telegramRouteFloors: [],
      discordRouteFloors: [],
      webhookRouteFloors: [],
    },
  ])) {
  }
  assert.equal(impPeer.closed()?.code, 1008);
  assert.equal(
    hostPeer.sent.some((text) => text.includes('"sessions-ended"') && text.includes("sess-imp")),
    true,
  );
  service.close();
  await runtime.dispose();
});

await check("AuthEventJournal skips undecodable lines and fails closed on a complete bad-MAC line", async () => {
  const dir = mkdtempSync(join(tmpdir(), "signal-journal-"));
  const secret = "j".repeat(48);
  try {
    const writer = new AuthEventJournal(dir, secret);
    const now = Date.now();
    await Effect.runPromise(writer.append('{"type":"remote-session-ended"}'));
    await Effect.runPromise(writer.close());
    const file = join(dir, readdirSync(dir)[0] ?? "");
    const valid = readFileSync(file, "utf8");

    writeFileSync(file, `${valid}\n${valid.trim().slice(0, 30)}`);
    const writerAfterCrash = new AuthEventJournal(dir, secret);
    await Effect.runPromise(writerAfterCrash.append('{"type":"remote-session-ended","afterCrash":true}'));
    const truncated = await Effect.runPromise(writerAfterCrash.read(now - 60_000));
    assert.equal(truncated.complete, true);
    assert.equal(truncated.bodies.length, 2);
    await Effect.runPromise(writerAfterCrash.close());

    writeFileSync(file, `${valid}\n${JSON.stringify({ at: now + 1, body: '{"forged":true}', mac: "AAAA" })}\n`);
    const reader = new AuthEventJournal(dir, secret);
    const forged = await Effect.runPromise(reader.read(now - 60_000));
    assert.equal(forged.complete, false);
    assert.equal(forged.bodies.length, 2);
    await Effect.runPromise(reader.close());
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

await check(
  "IngressQueue evicts caches and sealed entries on route revocation, epoch revocation, and key clear",
  async () => {
    const keyPair = await createStoredHostGrantKeyPair();
    const queue = new IngressQueue(() => Effect.succeed({ hostId: "host-q-evict", state: "starting" as const }));
    queue.rememberKey("host-q-evict", keyPair.publicKey);
    const queuedMsg: QueuedSignalMessage = {
      type: "slack-delivery",
      version: 1,
      requestId: "req-evict-1",
      teamId: "T1",
      kind: "events",
      retryNum: null,
      retryReason: null,
      bodyBase64: Buffer.from('{"event":{}}').toString("base64"),
    };
    await Effect.runPromise(
      queue.offline({ platform: "slack", appId: "A1", teamId: "T1" }, queueRouteKey("slack", "A1:T1"), true, queuedMsg),
    );
    queue.rememberKey("host-q-evict", null);
    assert.equal(queue.handOver().entries.length, 0);
    queue.close();

    let wakeCalls = 0;
    let routeActive = true;
    const { tokens, sign } = await makeSigningFixture("sig-queue-evict");
    const runtime = ManagedRuntime.make(Layer.succeed(SignalTokens, tokens));
    const service = new SignalService(tokens, 16, 16, 200, {
      routeWaker: () => {
        wakeCalls += 1;
        return Effect.succeed(
          routeActive
            ? { hostId: "host-q-1", state: "starting" as const }
            : { hostId: null, state: "not_hosted" as const },
        );
      },
    });
    const now = Math.floor(Date.now() / 1_000);
    const hostTicket = await sign(
      {
        jti: randomUUID(),
        sessionId: "sess-q-1",
        hostId: "host-q-1",
        userId: "user-q-1",
        membershipId: "mem-q-1",
        role: "host",
        authEpoch: 1,
        protocolMinimum: 2,
        protocolMaximum: 2,
        sessionExpiresAt: now + 3_600,
      },
      REMOTE_TICKET_AUDIENCE,
      now,
      now + 300,
    );
    const slackRoute = await sign(
      { hid: "host-q-1", teams: [{ id: "T1", appId: "A1", linkedAt: now }] },
      SLACK_ROUTE_AUDIENCE,
      now,
      now + 300,
    );
    const peer = makeTestSocket("q-1");
    service.connect(peer.socket);
    const hello = service.dispatchRaw(
      peer.socket,
      JSON.stringify({
        type: "hello",
        version: 1,
        peer: "ingress",
        token: hostTicket,
        slackRoute,
        queueKey: keyPair.publicKey,
      }),
    );
    if (hello) await runtime.runPromise(hello);
    const disc = service.disconnectSyncOrEffect(peer.socket, 1000);
    if (disc) await runtime.runPromise(disc);

    await Effect.runPromise(
      service.deliverSlack("A1", "T1", {
        kind: "events",
        body: Buffer.from('{"event":{}}'),
        retryNum: null,
        retryReason: null,
        wakes: true,
        chatter: false,
      }),
    );
    routeActive = false;
    service.revokeSlackRoute("A1", "T1", now + 10);
    await Effect.runPromise(
      service.deliverSlack("A1", "T1", {
        kind: "events",
        body: Buffer.from('{"event":{}}'),
        retryNum: null,
        retryReason: null,
        wakes: true,
        chatter: false,
      }),
    );
    assert.equal(wakeCalls, 2);
    assert.equal(service.handOverQueue().entries.length, 0);
    service.close();
    await runtime.dispose();
  },
);

await check("Discord and Telegram revocations synchronously block calls, callbacks, and file grants", async () => {
  const tgServer = Bun.serve({
    port: 0,
    fetch(req) {
      const path = new URL(req.url).pathname;
      if (path.includes("/getFile"))
        return Response.json({ ok: true, result: { file_path: "docs/a.txt", file_size: 4 } });
      if (path.startsWith("/file/")) return new Response("data", { headers: { "Content-Type": "text/plain" } });
      return Response.json({ ok: true, result: true });
    },
  });
  try {
    const { jwks, sessionSecret, tokens, sign } = await makeSigningFixture("sig-dt");
    const telegram = {
      bot: new TelegramBotApi({
        bots: [{ botId: "123456", token: "123456:secret" }],
        webhookSecret: "w".repeat(32),
        webhookOrigin: null,
        apiOrigin: `http://127.0.0.1:${tgServer.port}`,
      }),
      files: new TelegramFileTokens("x".repeat(48)),
    };
    const service = new SignalService(tokens, 16, 16, 200, { discord: true, telegram });
    const runtime = ManagedRuntime.make(Layer.succeed(SignalTokens, tokens));
    const config = readRemoteApiConfig({
      REMOTE_TLS_DISABLED: "true",
      REMOTE_CONTROL_PLANE_URL: "http://127.0.0.1:9",
      REMOTE_TICKET_PUBLIC_KEYS: jwks,
      REMOTE_SESSION_SECRET: sessionSecret,
      REMOTE_AUTH_WEBHOOK_SECRET: "a".repeat(48),
      TURN_SHARED_SECRET: "t".repeat(48),
      TURN_HOST: "turn.example",
      SIGNAL_ID: "sig-dt",
    });
    const app = createRemoteApiApp(
      config,
      service,
      runtime,
      new TurnRelays(config),
      new SignalEntry(config),
      () => null,
      makeTestAppOptions(sessionSecret),
    );
    const now = Math.floor(Date.now() / 1_000);
    const hostTicket = await sign(
      {
        jti: randomUUID(),
        sessionId: "sess-dt-1",
        hostId: "host-dt-1",
        userId: "user-dt-1",
        membershipId: "mem-dt-1",
        role: "host",
        authEpoch: 1,
        protocolMinimum: 2,
        protocolMaximum: 2,
        sessionExpiresAt: now + 3_600,
      },
      REMOTE_TICKET_AUDIENCE,
      now,
      now + 300,
    );
    const telegramRoute = await sign(
      {
        hid: "host-dt-1",
        chats: [
          { botId: "123456", id: "100", linkedAt: now },
          { botId: "123456", id: "200", linkedAt: now },
        ],
      },
      TELEGRAM_ROUTE_AUDIENCE,
      now,
      now + 300,
    );
    const discordRoute = await sign(
      { hid: "host-dt-1", guilds: [{ id: "111111111111111111", linkedAt: now }] },
      DISCORD_ROUTE_AUDIENCE,
      now,
      now + 300,
    );
    const peer = makeTestSocket("dt-1");
    service.connect(peer.socket);
    const dispatch = async (payload: SignalClientMessage) => {
      const effect = service.dispatchRaw(peer.socket, JSON.stringify(payload));
      if (effect) await runtime.runPromise(effect);
    };
    await dispatch({ type: "hello", version: 1, peer: "ingress", token: hostTicket, telegramRoute, discordRoute });
    const sessionMsg = peer.sent
      .map((text) => decodeSignalServerMessage(JSON.parse(text)))
      .find((entry) => entry?.type === "discord-session");
    if (sessionMsg?.type !== "discord-session") throw new Error("Missing discord-session.");

    service.deliverTelegram("123456", "100", Buffer.from('{"update_id":1}'), "cb-100");
    await dispatch({
      type: "telegram-call",
      version: 1,
      requestId: "req-file",
      botId: "123456",
      method: "getFile",
      params: { chat_id: 100, file_id: "F1" },
    });
    await dispatch({
      type: "telegram-call",
      version: 1,
      requestId: "req-up",
      botId: "123456",
      method: "sendDocument",
      params: { chat_id: 100, file_name: "a.txt" },
    });
    const fileRes = decodeSignalServerMessage(
      JSON.parse(
        await peer.waitForSent((text) => text.includes('"telegram-call-result"') && text.includes('"req-file"')),
      ),
    );
    const upRes = decodeSignalServerMessage(
      JSON.parse(
        await peer.waitForSent((text) => text.includes('"telegram-call-result"') && text.includes('"req-up"')),
      ),
    );
    assert.equal(fileRes?.type === "telegram-call-result" && fileRes.ok, true);
    assert.equal(upRes?.type === "telegram-call-result" && upRes.ok, true);
    const fileToken =
      fileRes?.type === "telegram-call-result" && fileRes.ok && "fileToken" in fileRes.result
        ? fileRes.result.fileToken
        : "";
    const uploadToken =
      upRes?.type === "telegram-call-result" && upRes.ok && "uploadToken" in upRes.result
        ? upRes.result.uploadToken
        : "";

    service.revokeTelegramRoute("123456", "100", now + 5);
    await dispatch({
      type: "telegram-call",
      version: 1,
      requestId: "req-cb",
      botId: "123456",
      method: "answerCallbackQuery",
      params: { callback_query_id: "cb-100" },
    });
    const cbRes = decodeSignalServerMessage(
      JSON.parse(
        await peer.waitForSent((text) => text.includes('"telegram-call-result"') && text.includes('"req-cb"')),
      ),
    );
    assert.equal(cbRes?.type === "telegram-call-result" && cbRes.ok, false);
    assert.equal(
      (await app.handle(new Request(`http://signal.test${TELEGRAM_FILES_PATH}/${fileToken}`, { method: "GET" })))
        .status,
      404,
    );
    assert.equal(
      (
        await app.handle(
          new Request(`http://signal.test${TELEGRAM_UPLOADS_PATH}/${uploadToken}`, { method: "POST", body: "hi" }),
        )
      ).status,
      404,
    );

    service.revoke("host-dt-1", 2);
    assert.deepEqual(service.discordCaller(sessionMsg.token, "111111111111111111"), {
      ok: false,
      code: "unauthorized",
    });
    assert.equal(service.deliverDiscord("111111111111111111", { kind: "removed" }), false);
    service.close();
    await runtime.dispose();
  } finally {
    tgServer.stop(true);
  }
});

await check("Discord react rejects dot segments and accepts keycap, flag, and custom emoji", () => {
  const base = {
    op: "react",
    guildId: "111111111111111111",
    channelId: "222222222222222222",
    messageId: "333333333333333333",
    on: true,
  };
  for (const bad of [".", ".."]) assert.equal(decodeDiscordApiRequest({ ...base, emoji: bad }), null);
  for (const good of ["#️⃣", "1️⃣", "🇵🇱", "👍", "openbot_wave:123456789012345678"])
    assert.notEqual(decodeDiscordApiRequest({ ...base, emoji: good }), null);
});

await check(
  "Imported refusals keep queued deliveries of a moved Slack, Telegram, Discord, or webhook route",
  async () => {
    const keyPair = await createStoredHostGrantKeyPair();
    const { sessionSecret, tokens, sign } = await makeSigningFixture("sig-move");
    const telegram = {
      bot: new TelegramBotApi({
        bots: [{ botId: "123456", token: "123456:secret" }],
        webhookSecret: "w".repeat(32),
        webhookOrigin: null,
        apiOrigin: "http://127.0.0.1:9",
      }),
      files: new TelegramFileTokens("x".repeat(48)),
    };
    const forked: Promise<unknown>[] = [];
    const service = new SignalService(tokens, 16, 16, 200, {
      discord: true,
      telegram,
      webhookFloorSecret: sessionSecret,
      routeWaker: () => Effect.succeed({ hostId: "host-move-b", state: "starting" as const }),
      fork: (work) => {
        forked.push(Effect.runPromise(work));
      },
    });
    const runtime = ManagedRuntime.make(Layer.succeed(SignalTokens, tokens));
    const now = Math.floor(Date.now() / 1_000);
    const makeTicket = (hostId: string) =>
      sign(
        {
          jti: randomUUID(),
          sessionId: `sess-${randomUUID()}`,
          hostId,
          userId: `user-${hostId}`,
          membershipId: `mem-${hostId}`,
          role: "host",
          authEpoch: 1,
          protocolMinimum: 2,
          protocolMaximum: 2,
          sessionExpiresAt: now + 3_600,
        },
        REMOTE_TICKET_AUDIENCE,
        now,
        now + 300,
      );
    const makeRoutes = async (hostId: string, linkedAt: number) => ({
      slackRoute: await sign(
        { hid: hostId, teams: [{ id: "T1", appId: "A1", linkedAt }] },
        SLACK_ROUTE_AUDIENCE,
        now,
        now + 300,
      ),
      telegramRoute: await sign(
        { hid: hostId, chats: [{ botId: "123456", id: "100", linkedAt }] },
        TELEGRAM_ROUTE_AUDIENCE,
        now,
        now + 300,
      ),
      discordRoute: await sign(
        { hid: hostId, guilds: [{ id: "111111111111111111", linkedAt }] },
        DISCORD_ROUTE_AUDIENCE,
        now,
        now + 300,
      ),
      webhookRoute: await sign(
        { hid: hostId, routes: [{ id: "wh-move-1", linkedAt }] },
        WEBHOOK_ROUTE_AUDIENCE,
        now,
        now + 300,
      ),
    });
    const join = async (id: string, hostId: string, linkedAt: number) => {
      const peer = makeTestSocket(id);
      service.connect(peer.socket);
      const routes = await makeRoutes(hostId, linkedAt);
      const eff = service.dispatchRaw(
        peer.socket,
        JSON.stringify({
          type: "hello",
          version: 1,
          peer: "ingress",
          token: await makeTicket(hostId),
          ...routes,
          mcpRelay: true,
          queueKey: keyPair.publicKey,
        }),
      );
      if (eff) await runtime.runPromise(eff);
      return peer;
    };

    const peerA = await join("move-a", "host-move-a", now - 100);
    const peerB = await join("move-b-1", "host-move-b", now);
    const goneB = service.disconnectSyncOrEffect(peerB.socket, 1000);
    if (goneB) await runtime.runPromise(goneB);

    await Effect.runPromise(
      service.deliverSlack("A1", "T1", {
        kind: "events",
        body: Buffer.from('{"event":{}}'),
        retryNum: null,
        retryReason: null,
        wakes: true,
        chatter: false,
      }),
    );
    service.deliverTelegram("123456", "100", Buffer.from('{"update_id":1}'), null, false, true, true);
    service.deliverDiscord("111111111111111111", {
      kind: "message",
      message: {
        id: "1",
        channelId: "2",
        authorId: "3",
        authorName: "u",
        authorRoleIds: null,
        content: "hi",
        replyTo: null,
        attachments: [],
        sentAt: new Date().toISOString(),
      },
    });
    await Promise.all(forked);
    service.adoptQueue({
      keys: [["host-move-b", keyPair.publicKey]],
      entries: [
        {
          id: "wh-entry-1",
          hostId: "host-move-b",
          route: { platform: "webhook", routeId: "wh-move-1" },
          routeKey: queueRouteKey("webhook", "wh-move-1"),
          sealed: "sealed-webhook-body",
          telegramCallback: null,
          expiresAt: Date.now() + 60_000,
        },
      ],
    });

    for (const _ of service.importRefusalSteps([
      {
        usedTicketIds: [],
        revokedEpochs: [],
        revokedSessions: [],
        endedHostSessions: [],
        slackRouteFloors: [],
        telegramRouteFloors: [],
        discordRouteFloors: [],
        webhookRouteFloors: [],
      },
    ])) {
    }
    assert.equal(peerA.closed(), null);
    const peerB2 = await join("move-b-2", "host-move-b", now);
    const flushed = peerB2.sent
      .map((text) => decodeSignalServerMessage(JSON.parse(text)))
      .filter((msg) => msg?.type === "queued-delivery");
    assert.equal(flushed.length, 3);
    const remainingWebhook = service
      .handOverQueue()
      .entries.filter((entry) => entry.routeKey === queueRouteKey("webhook", "wh-move-1"));
    assert.equal(remainingWebhook.length, 1);
    service.close();
    await runtime.dispose();
  },
);

await check(
  "Host epoch revocation keeps IngressQueue key when a socket with the same or newer epoch is connected",
  async () => {
    const keyPair = await createStoredHostGrantKeyPair();
    for (const order of ["event-then-hello", "hello-then-event"] as const) {
      const { tokens, sign } = await makeSigningFixture(`sig-epoch-${order}`);
      const runtime = ManagedRuntime.make(Layer.succeed(SignalTokens, tokens));
      const service = new SignalService(tokens, 16, 16, 200, {
        routeWaker: () => Effect.succeed({ hostId: "host-epoch-1", state: "starting" as const }),
      });
      const now = Math.floor(Date.now() / 1_000);
      const makeTicket = (authEpoch: number) =>
        sign(
          {
            jti: randomUUID(),
            sessionId: `sess-${randomUUID()}`,
            hostId: "host-epoch-1",
            userId: "user-epoch-1",
            membershipId: "mem-epoch-1",
            role: "host",
            authEpoch,
            protocolMinimum: 2,
            protocolMaximum: 2,
            sessionExpiresAt: now + 3_600,
          },
          REMOTE_TICKET_AUDIENCE,
          now,
          now + 300,
        );
      const slackRoute = await sign(
        { hid: "host-epoch-1", teams: [{ id: "T1", appId: "A1", linkedAt: now }] },
        SLACK_ROUTE_AUDIENCE,
        now,
        now + 300,
      );
      if (order === "event-then-hello") service.revoke("host-epoch-1", 2);
      const peer = makeTestSocket(`epoch-${order}`);
      service.connect(peer.socket);
      const hello = service.dispatchRaw(
        peer.socket,
        JSON.stringify({
          type: "hello",
          version: 1,
          peer: "ingress",
          token: await makeTicket(2),
          slackRoute,
          queueKey: keyPair.publicKey,
        }),
      );
      if (hello) await runtime.runPromise(hello);
      if (order === "hello-then-event") service.revoke("host-epoch-1", 2);
      assert.equal(peer.closed(), null);
      const gone = service.disconnectSyncOrEffect(peer.socket, 1000);
      if (gone) await runtime.runPromise(gone);
      await Effect.runPromise(
        service.deliverSlack("A1", "T1", {
          kind: "events",
          body: Buffer.from('{"event":{}}'),
          retryNum: null,
          retryReason: null,
          wakes: true,
          chatter: false,
        }),
      );
      assert.equal(service.handOverQueue().entries.length, 1);
      service.close();
      await runtime.dispose();
    }
  },
);

signal.close();
mkdirSync(OUT, { recursive: true });
const report = {
  passed: checks.filter((check) => check.passed).length,
  failed: checks.filter((check) => !check.passed).length,
  checks,
};
writeFileSync(resolve(OUT, "report.json"), `${JSON.stringify(report, null, 2)}\n`);
for (const failed of checks.filter((entry) => !entry.passed))
  process.stderr.write(`FAIL ${failed.name}: ${failed.error}\n`);
if (report.failed > 0) process.exitCode = 1;
