import { join, resolve } from "node:path";
import { Effect } from "effect";
import { CompanySignInService } from "../src/server/company-sign-in";
import { encodeBase64Url, sha256 } from "../src/server/crypto";
import { DiscordAppService } from "../src/server/discord-app";
import { RemoteControlPlane } from "../src/server/remote-control-plane";
import { SlackAppService } from "../src/server/slack-app";
import type { AuthUser } from "../src/server/types";
import { createChecks, reportChecks } from "./e2e-checks";
import { localD1 } from "./local-d1";
import { ticketKeys } from "./test-keys";

const ROOT = resolve(import.meta.dirname, "../../..");
const OUT = join(ROOT, ".openbot-build", "remote-membership-race-e2e");
const HOUR = 60 * 60 * 1000;

interface MembershipRow {
  membership_id: string;
  role: string;
  status: string;
  removed_at: number | null;
}

const { checks, check } = createChecks();

async function outcome<A, E extends object>(operation: Effect.Effect<A, E>) {
  const result = await Effect.runPromise(Effect.result(operation));
  if (result._tag === "Success") return { code: null, status: null };
  return {
    code: "code" in result.failure ? String(result.failure.code) : result.failure.constructor.name,
    status: "status" in result.failure ? Number(result.failure.status) : null,
  };
}

function interleavedDatabase(database: D1Database) {
  let pending: (() => Promise<void>) | null = null;
  const wrapped: D1Database = {
    prepare: (query) => database.prepare(query),
    batch: async <T>(statements: D1PreparedStatement[]) => {
      const hook = pending;
      pending = null;
      if (hook) await hook();
      return database.batch<T>(statements);
    },
    exec: (query) => database.exec(query),
    withSession: (constraintOrBookmark) => database.withSession(constraintOrBookmark),
    dump: () => database.dump(),
  };
  return {
    database: wrapped,
    beforeNextBatch<A>(hook: () => Promise<A>) {
      const ran: { result?: A } = {};
      pending = async () => {
        ran.result = await hook();
      };
      return ran;
    },
  };
}

const local = await localD1("remote-membership-race-e2e");
const d1 = local.database;

let clock = Date.now();
const tick = () => {
  clock += 1000;
};
const fetchCalls: string[] = [];
const interleave = interleavedDatabase(d1);
const plane = new RemoteControlPlane(
  {
    DB: interleave.database,
    ...(await ticketKeys()),
  },
  {
    now: () => clock,
    schedule: () => undefined,
    fetch: async (input) => {
      fetchCalls.push(String(input));
      return new Response(null, { status: 200 });
    },
  },
);

async function seed(hostId: string) {
  const now = clock;
  const user = (name: string) => `${hostId}-${name}`;
  const membership = (name: string) => `${hostId}:${name}`;
  const users = ["owner", "admin-a", "admin-b", "member"].map(user);
  const roles = { owner: "owner", "admin-a": "admin", "admin-b": "admin", member: "member" } as const;
  await d1.batch([
    ...users.map((id) =>
      d1
        .prepare(
          "INSERT INTO users(id, identity_key, email, name, avatar_url, created_at, updated_at) VALUES (?, ?, ?, ?, NULL, ?, ?)",
        )
        .bind(id, `email:${id}@example.test`, `${id}@example.test`, id, now, now),
    ),
    d1
      .prepare(
        "INSERT INTO remote_hosts(host_id, owner_user_id, name, created_at, updated_at) VALUES (?, ?, 'Host', ?, ?)",
      )
      .bind(hostId, user("owner"), now, now),
    d1
      .prepare(
        "INSERT INTO server_member_limits(server_id, owner_user_id, member_limit, created_at, updated_at) VALUES (?, ?, 10, ?, ?)",
      )
      .bind(hostId, user("owner"), now, now),
    ...Object.entries(roles).map(([name, role]) =>
      d1
        .prepare(
          `INSERT INTO remote_memberships(membership_id, host_id, user_id, role, status, created_at, updated_at)
           VALUES (?, ?, ?, ?, 'active', ?, ?)`,
        )
        .bind(membership(name), hostId, user(name), role, now, now),
    ),
  ]);
  const memberId = membership("member");
  const read = async () => {
    const row = await d1
      .prepare("SELECT membership_id, role, status, removed_at FROM remote_memberships WHERE membership_id = ?")
      .bind(memberId)
      .first<MembershipRow>();
    if (!row) throw new Error(`The membership ${memberId} is missing.`);
    return row;
  };
  const epoch = async () =>
    Number(
      (await d1.prepare("SELECT auth_epoch FROM remote_hosts WHERE host_id = ?").bind(hostId).first())?.auth_epoch,
    );
  const events = async () =>
    Number((await d1.prepare("SELECT COUNT(*) AS count FROM remote_auth_events").first())?.count);
  const revokeEvents = async () =>
    Number(
      (
        await d1
          .prepare(
            `SELECT COUNT(*) AS count FROM remote_auth_events
              WHERE json_extract(payload, '$.type') = 'remote-membership-revoked'
                AND json_extract(payload, '$.membershipId') = ?`,
          )
          .bind(memberId)
          .first()
      )?.count,
    );
  const openSession = async () => {
    const sessionId = crypto.randomUUID();
    await d1
      .prepare(
        `INSERT INTO remote_sessions(session_id, host_id, user_id, membership_id, started_at, ended_at, expires_at)
         VALUES (?, ?, ?, ?, ?, NULL, ?)`,
      )
      .bind(sessionId, hostId, user("member"), memberId, clock, clock + HOUR)
      .run();
    return sessionId;
  };
  const sessionEnded = async (sessionId: string) =>
    (await d1.prepare("SELECT ended_at FROM remote_sessions WHERE session_id = ?").bind(sessionId).first())?.ended_at ??
    null;
  return {
    hostId,
    adminA: user("admin-a"),
    adminB: user("admin-b"),
    memberId,
    read,
    epoch,
    events,
    revokeEvents,
    openSession,
    sessionEnded,
  };
}

async function staleRoleChangeCannotBringBackARemovedMember() {
  const host = await seed("host-race");
  const removal = interleave.beforeNextBatch(async () => {
    const seenByB = await host.read();
    tick();
    const revoke = await outcome(
      plane.changeMembership(host.adminA, { hostId: host.hostId, membershipId: host.memberId, revoke: true }),
    );
    const removed = await host.read();
    const session = await host.openSession();
    return { seenByB, revoke, removed, session, epoch: await host.epoch(), events: await host.events() };
  });
  tick();
  const change = await outcome(
    plane.changeMembership(host.adminB, { hostId: host.hostId, membershipId: host.memberId, role: "admin" }),
  );
  const after = await host.read();
  const during = removal.result;
  check("race: admin A's removal ran between admin B's reads and writes", during !== undefined);
  if (!during) return;
  check(
    "race: admin B read the member as active, before the removal",
    during.seenByB.status === "active",
    during.seenByB,
  );
  check("race: admin A removes the member", during.revoke.code === null && during.removed.status === "revoked", {
    outcome: during.revoke,
    removed: during.removed,
  });
  check(
    "race: admin B's stale role change fails with 409 membership_changed",
    change.code === "membership_changed" && change.status === 409,
    change,
  );
  check("race: the member stays revoked", after.status === "revoked", after);
  check(
    "race: the member keeps the removal time of admin A",
    after.removed_at !== null && after.removed_at === during.removed.removed_at,
    { removedByA: during.removed.removed_at, after: after.removed_at },
  );
  check("race: the member keeps the role from before", after.role === "member", after);
  const epoch = await host.epoch();
  check("race: admin B's refused change keeps the host auth epoch", epoch === during.epoch, {
    before: during.epoch,
    after: epoch,
  });
  const events = await host.events();
  check("race: admin B's refused change adds no auth events", events === during.events, {
    before: during.events,
    after: events,
  });
  const endedAt = await host.sessionEnded(during.session);
  check("race: admin B's refused change ends no session", endedAt === null, { endedAt });
}

async function roleChangeWithNoRaceSucceeds() {
  const host = await seed("host-plain");
  tick();
  const change = await outcome(
    plane.changeMembership(host.adminB, { hostId: host.hostId, membershipId: host.memberId, role: "admin" }),
  );
  const after = await host.read();
  check("plain: admin B's role change succeeds", change.code === null, change);
  check("plain: the member is an active admin", after.role === "admin" && after.status === "active", after);
  check("plain: the member has no removal time", after.removed_at === null, after);
}

async function twoRemovalsBothSucceed() {
  const host = await seed("host-double");
  const removal = interleave.beforeNextBatch(async () => {
    const seenByB = await host.read();
    tick();
    const revoke = await outcome(
      plane.changeMembership(host.adminA, { hostId: host.hostId, membershipId: host.memberId, revoke: true }),
    );
    return { seenByB, revoke, removed: await host.read() };
  });
  tick();
  const raced = await outcome(
    plane.changeMembership(host.adminB, { hostId: host.hostId, membershipId: host.memberId, revoke: true }),
  );
  const afterRaced = await host.read();
  tick();
  const again = await outcome(
    plane.changeMembership(host.adminB, { hostId: host.hostId, membershipId: host.memberId, revoke: true }),
  );
  const after = await host.read();
  const during = removal.result;
  check("double: admin A's removal ran between admin B's reads and writes", during !== undefined);
  if (!during) return;
  check(
    "double: admin B read the member as active, before the removal",
    during.seenByB.status === "active",
    during.seenByB,
  );
  check("double: admin A's removal succeeds", during.revoke.code === null, during.revoke);
  check("double: admin B's removal from a stale read succeeds", raced.code === null, raced);
  check("double: a second removal from a fresh read succeeds", again.code === null, again);
  check("double: the member is revoked", afterRaced.status === "revoked" && after.status === "revoked", {
    afterRaced,
    after,
  });
  check(
    "double: the removal time stays the time of the first removal",
    during.removed.removed_at !== null &&
      afterRaced.removed_at === during.removed.removed_at &&
      after.removed_at === during.removed.removed_at,
    { first: during.removed.removed_at, afterRaced: afterRaced.removed_at, after: after.removed_at },
  );
}

async function removalWinsOverAConcurrentRoleChange() {
  const host = await seed("host-role-race");
  const promotion = interleave.beforeNextBatch(async () => {
    const seenByB = await host.read();
    tick();
    const change = await outcome(
      plane.changeMembership(host.adminA, { hostId: host.hostId, membershipId: host.memberId, role: "admin" }),
    );
    return {
      seenByB,
      change,
      promoted: await host.read(),
      epoch: await host.epoch(),
      revokeEvents: await host.revokeEvents(),
    };
  });
  tick();
  const removal = await outcome(
    plane.changeMembership(host.adminB, { hostId: host.hostId, membershipId: host.memberId, revoke: true }),
  );
  const after = await host.read();
  const during = promotion.result;
  check("role race: admin A's role change ran between admin B's reads and writes", during !== undefined);
  if (!during) return;
  check(
    "role race: admin B read the member as a member, before the role change",
    during.seenByB.role === "member" && during.seenByB.status === "active",
    during.seenByB,
  );
  check(
    "role race: admin A makes the member an admin",
    during.change.code === null && during.promoted.role === "admin",
    { outcome: during.change, promoted: during.promoted },
  );
  check("role race: admin B's removal succeeds", removal.code === null, removal);
  check("role race: the member is revoked", after.status === "revoked" && after.removed_at !== null, after);
  check("role race: the removal keeps the newer role", after.role === "admin", after);
  const epoch = await host.epoch();
  const revokeEvents = await host.revokeEvents();
  check(
    "role race: the removal keeps the host auth epoch and queues one membership revoke",
    epoch === during.epoch && revokeEvents === during.revokeEvents + 1,
    { epochBefore: during.epoch, epochAfter: epoch, revokeEventsBefore: during.revokeEvents, revokeEvents },
  );
}

async function ownerTransferDeleteHostAndOAuthOwnership() {
  const host = await seed("host-transfer-guard");
  const ownerId = `${host.hostId}-owner`;
  const ownerUser: AuthUser = {
    id: ownerId,
    email: `${ownerId}@example.test`,
    name: ownerId,
    avatarUrl: null,
    analyticsEnabled: null,
    chatColor: null,
  };
  const newOwnerUser: AuthUser = {
    id: host.adminA,
    email: `${host.adminA}@example.test`,
    name: host.adminA,
    avatarUrl: null,
    analyticsEnabled: null,
    chatColor: null,
  };
  const scimToken = "obscim_transfer-guard";
  const scimTokenHash = await Effect.runPromise(sha256(scimToken));
  await d1.batch([
    d1
      .prepare(
        `INSERT INTO company_sign_in_connections(
           host_id, issuer, client_id, client_secret_ciphertext, enabled, updated_by_user_id, tested_at, scim_token_hash, created_at, updated_at
         ) VALUES (?, 'https://idp.test', 'cid', 'sec', 1, ?, 1, ?, 1, 1)`,
      )
      .bind(host.hostId, ownerId, scimTokenHash),
    d1
      .prepare("INSERT INTO company_sign_in_domains(domain, host_id) VALUES ('transfer-guard.test', ?)")
      .bind(host.hostId),
    d1
      .prepare(
        "INSERT INTO telegram_link_codes(code_hash, bot_id, host_id, account_id, expires_at) VALUES ('tg-transfer-1', 'bot1', ?, ?, ?)",
      )
      .bind(host.hostId, ownerId, clock + HOUR),
    d1
      .prepare(
        "INSERT INTO slack_workspace_routes(team_id, host_id, account_id, app_id, bot_user_id, connected_at) VALUES ('T-KEEP', ?, ?, 'A1', 'U1', 1)",
      )
      .bind(host.hostId, ownerId),
  ]);
  const keyPair = await crypto.subtle.generateKey({ name: "ECDH", namedCurve: "P-256" }, true, ["deriveBits"]);
  const hostPublicKey = encodeBase64Url(new Uint8Array(await crypto.subtle.exportKey("raw", keyPair.publicKey)));
  const slack = new SlackAppService(
    { DB: d1, SLACK_CLIENT_ID: "cid", SLACK_CLIENT_SECRET: "csec", SLACK_STATE_SECRET: "s".repeat(40) },
    {
      now: () => clock,
      fetch: async () =>
        Response.json({
          ok: true,
          token_type: "bot",
          access_token: "xoxb-1",
          bot_user_id: "U2",
          app_id: "A2",
          team: { id: "TLATE" },
        }),
    },
  );
  const discord = new DiscordAppService(
    { DB: d1, DISCORD_CLIENT_ID: "cid", DISCORD_CLIENT_SECRET: "csec", DISCORD_STATE_SECRET: "d".repeat(40) },
    {
      now: () => clock,
      fetch: async () => Response.json({ guild: { id: "9876543210", name: "Guild" } }),
    },
  );
  const slackUrl = await Effect.runPromise(
    slack.authorizeUrl(ownerUser, {
      hostId: host.hostId,
      hostNonce: "nonce-1234567890abcdef",
      hostPublicKey,
      redirectUri: "https://openbot.test/v2/slack/callback",
    }),
  );
  const discordUrl = await Effect.runPromise(
    discord.authorizeUrl(ownerUser, {
      hostId: host.hostId,
      hostNonce: "nonce-1234567890abcdef",
      hostPublicKey,
      redirectUri: "https://openbot.test/v2/discord/callback",
    }),
  );
  const slackState = new URL(slackUrl).searchParams.get("state") ?? "";
  const discordState = new URL(discordUrl).searchParams.get("state") ?? "";
  const transfer = await Effect.runPromise(
    plane.createOwnerTransfer(ownerUser, { hostId: host.hostId, email: newOwnerUser.email }),
  );
  await Effect.runPromise(plane.acceptOwnerTransfer(newOwnerUser, transfer.transferId));
  await d1
    .prepare("UPDATE company_sign_in_connections SET updated_by_user_id = ? WHERE host_id = ?")
    .bind(ownerId, host.hostId)
    .run();
  const companySignIn = new CompanySignInService(
    { DB: d1, COMPANY_SIGN_IN_SECRET: "a".repeat(64) },
    { now: () => clock },
  );
  const scimConnection = await Effect.runPromise(companySignIn.scimConnection(scimToken));
  const tgLeft = await d1
    .prepare("SELECT COUNT(*) AS count FROM telegram_link_codes WHERE host_id = ?")
    .bind(host.hostId)
    .first<{ count: number }>();
  check(
    "transfer: SCIM acts as the new owner, also when the former owner saved the connection, and pending telegram_link_codes are deleted",
    scimConnection.hostId === host.hostId && scimConnection.actorUserId === host.adminA && tgLeft?.count === 0,
    { scimConnection, tgLeft },
  );

  const slackAfter = await outcome(
    slack.complete({ code: "c1", state: slackState, redirectUri: "https://openbot.test/v2/slack/callback" }),
  );
  const discordAfter = await outcome(
    discord.complete({ code: "c1", state: discordState, redirectUri: "https://openbot.test/v2/discord/callback" }),
  );
  const lateSlackRoute = await d1.prepare("SELECT team_id FROM slack_workspace_routes WHERE team_id = 'TLATE'").first();
  const lateDiscordRoute = await d1
    .prepare("SELECT guild_id FROM discord_guild_routes WHERE guild_id = '9876543210'")
    .first();
  check(
    "oauth: Slack and Discord callbacks reject a state from a former owner with 403 forbidden and write no routes",
    slackAfter.status === 403 &&
      slackAfter.code === "forbidden" &&
      discordAfter.status === 403 &&
      discordAfter.code === "forbidden" &&
      lateSlackRoute === null &&
      lateDiscordRoute === null,
    { slackAfter, discordAfter, lateSlackRoute, lateDiscordRoute },
  );

  await Effect.runPromise(plane.createOwnerTransfer(newOwnerUser, { hostId: host.hostId, email: ownerUser.email }));
  const eventsBeforeFormerDelete = await host.events();
  await Effect.runPromise(plane.deleteHost(ownerId, host.hostId, true));
  await Effect.runPromise(plane.deleteHost(ownerId, host.hostId, false));
  const eventsAfterFormerDelete = await host.events();
  const remainingMembers = await d1
    .prepare("SELECT COUNT(*) AS count FROM remote_memberships WHERE host_id = ? AND status = 'active'")
    .bind(host.hostId)
    .first<{ count: number }>();
  const keptRoute = await d1
    .prepare("SELECT team_id FROM slack_workspace_routes WHERE team_id = 'T-KEEP' AND host_id = ?")
    .bind(host.hostId)
    .first();
  check(
    "deleteHost: former owner cannot delete memberships, routes, or queue events after ownership transfer",
    eventsAfterFormerDelete === eventsBeforeFormerDelete && (remainingMembers?.count ?? 0) >= 2 && keptRoute !== null,
    { eventsBeforeFormerDelete, eventsAfterFormerDelete, remainingMembers, keptRoute },
  );

  const pendingAfterFormerDelete = await d1
    .prepare("SELECT COUNT(*) AS count FROM remote_owner_transfers WHERE host_id = ? AND status = 'pending'")
    .bind(host.hostId)
    .first<{ count: number }>();
  check(
    "deleteHost: a former owner cannot cancel the pending transfer of the new owner",
    pendingAfterFormerDelete?.count === 1,
    pendingAfterFormerDelete,
  );

  const retained = await seed("host-retain-cleanup");
  const recipientId = `${(await seed("host-transfer-recipient")).hostId}-owner`;
  const recipientEvents = async () =>
    Number(
      (
        await d1
          .prepare(
            `SELECT COUNT(*) AS count FROM remote_auth_events
              WHERE json_extract(payload, '$.type') = 'account-servers-changed'
                AND json_extract(payload, '$.userId') = ?`,
          )
          .bind(recipientId)
          .first()
      )?.count,
    );
  const retainedOwnerId = `${retained.hostId}-owner`;
  const retainedOwner: AuthUser = {
    id: retainedOwnerId,
    email: `${retainedOwnerId}@example.test`,
    name: retainedOwnerId,
    avatarUrl: null,
    analyticsEnabled: null,
    chatColor: null,
  };
  await d1.batch([
    d1
      .prepare(
        "INSERT INTO auth_sessions(id, user_id, token_hash, expires_at, created_at, last_used_at) VALUES ('ds-retain', ?, 'dh-retain', ?, 1, 1)",
      )
      .bind(retainedOwnerId, clock + HOUR),
    d1
      .prepare(
        "INSERT INTO mobile_connect_links(link_hash, user_id, desktop_session_id, host_id, host_fingerprint, created_at) VALUES ('ml-retain', ?, 'ds-retain', ?, 'fp-retain', 1)",
      )
      .bind(retainedOwnerId, retained.hostId),
    d1
      .prepare(
        `INSERT INTO company_sign_in_connections(
           host_id, issuer, client_id, client_secret_ciphertext, enabled, updated_by_user_id, tested_at, created_at, updated_at
         ) VALUES (?, 'https://idp-retain.test', 'cid', 'sec', 1, ?, 1, 1, 1)`,
      )
      .bind(retained.hostId, retainedOwnerId),
    d1
      .prepare("INSERT INTO company_sign_in_domains(domain, host_id) VALUES ('retain-cleanup.test', ?)")
      .bind(retained.hostId),
  ]);
  await Effect.runPromise(
    plane.createOwnerTransfer(retainedOwner, { hostId: retained.hostId, email: `${recipientId}@example.test` }),
  );
  const recipientEventsBefore = await recipientEvents();
  await Effect.runPromise(plane.deleteHost(retainedOwnerId, retained.hostId, true));
  const recipientEventsAfter = await recipientEvents();
  check(
    "deleteHost: the recipient of a pending transfer gets one account-servers-changed event",
    recipientEventsAfter - recipientEventsBefore === 1,
    { recipientEventsBefore, recipientEventsAfter },
  );
  const pendingTransfer = await d1
    .prepare("SELECT status FROM remote_owner_transfers WHERE host_id = ?")
    .bind(retained.hostId)
    .first<{ status: string }>();
  const retainedDomain = await d1
    .prepare("SELECT domain FROM company_sign_in_domains WHERE host_id = ?")
    .bind(retained.hostId)
    .first();
  const retainedMobileLink = await d1
    .prepare("SELECT link_hash FROM mobile_connect_links WHERE host_id = ?")
    .bind(retained.hostId)
    .first();
  check(
    "deleteHost(retainIdentity=true): cancels pending transfers and removes company sign-in domains and mobile connect links",
    pendingTransfer?.status === "cancelled" && retainedDomain === null && retainedMobileLink === null,
    { pendingTransfer, retainedDomain, retainedMobileLink },
  );
}

async function acceptInviteConcurrentRevokedMembershipAndRevokedSelfLeave() {
  const host = await seed("host-invite-race");
  const ownerId = `${host.hostId}-owner`;
  const memberUserId = `${host.hostId}-member`;
  const joinerId = `${host.hostId}-joiner`;
  await d1
    .prepare(
      "INSERT INTO users(id, identity_key, email, name, avatar_url, created_at, updated_at) VALUES (?, ?, ?, ?, NULL, ?, ?)",
    )
    .bind(joinerId, `email:${joinerId}@example.test`, `${joinerId}@example.test`, joinerId, clock, clock)
    .run();
  await Effect.runPromise(
    plane.changeMembership(ownerId, { hostId: host.hostId, membershipId: host.memberId, revoke: true }),
  );
  const eventsBeforeSelfLeave = await host.events();
  tick();
  const selfLeave = await outcome(
    plane.changeMembership(memberUserId, { hostId: host.hostId, membershipId: host.memberId, revoke: true }),
  );
  const eventsAfterSelfLeave = await host.events();
  check(
    "revoked self-leave: already-revoked member calling revoke on own membership queues no new auth events",
    selfLeave.code === null && eventsAfterSelfLeave === eventsBeforeSelfLeave,
    { selfLeave, eventsBeforeSelfLeave, eventsAfterSelfLeave },
  );

  tick();
  const ownerUser: AuthUser = {
    id: ownerId,
    email: `${ownerId}@example.test`,
    name: ownerId,
    avatarUrl: null,
    analyticsEnabled: null,
    chatColor: null,
  };
  const joinerUser: AuthUser = {
    id: joinerId,
    email: `${joinerId}@example.test`,
    name: joinerId,
    avatarUrl: null,
    analyticsEnabled: null,
    chatColor: null,
  };
  const invite = await Effect.runPromise(
    plane.createInvite(ownerUser, { hostId: host.hostId, role: "member", permanent: false }),
  );
  interleave.beforeNextBatch(async () => {
    await d1
      .prepare(
        `INSERT INTO remote_memberships(membership_id, host_id, user_id, role, status, removed_at, created_at, updated_at)
         VALUES ('prior-revoked-id', ?, ?, 'member', 'revoked', ?, 1, 1)`,
      )
      .bind(host.hostId, joinerId, clock - 5_000)
      .run();
  });
  tick();
  const accepted = await outcome(plane.acceptInvite(joinerUser, invite.token));
  const joinerRow = await d1
    .prepare("SELECT membership_id, status FROM remote_memberships WHERE host_id = ? AND user_id = ?")
    .bind(host.hostId, joinerId)
    .first<{ membership_id: string; status: string }>();
  const inviteRow = await d1
    .prepare("SELECT used_at FROM remote_invites WHERE invite_id = ?")
    .bind(invite.inviteId)
    .first<{ used_at: number | null }>();
  check(
    "invite race: concurrent revoked membership with a different ID reactivates cleanly and consumes the single-use invite",
    accepted.code === null &&
      joinerRow?.membership_id === "prior-revoked-id" &&
      joinerRow.status === "active" &&
      inviteRow?.used_at !== null,
    { accepted, joinerRow, inviteRow },
  );
}

const scenarios = [
  staleRoleChangeCannotBringBackARemovedMember,
  roleChangeWithNoRaceSucceeds,
  twoRemovalsBothSucceed,
  removalWinsOverAConcurrentRoleChange,
  ownerTransferDeleteHostAndOAuthOwnership,
  acceptInviteConcurrentRevokedMembershipAndRevokedSelfLeave,
];
try {
  for (const scenario of scenarios) {
    try {
      await scenario();
    } catch (error) {
      check(scenario.name, false, { error: error instanceof Error ? error.message : String(error) });
    }
  }
  check("the control plane made no network request", fetchCalls.length === 0, { fetchCalls });
} finally {
  await local.dispose();
}

if (!(await reportChecks(OUT, checks))) process.exitCode = 1;
