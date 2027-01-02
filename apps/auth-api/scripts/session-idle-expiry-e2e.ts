import { join, resolve } from "node:path";
import { Effect } from "effect";
import { AuthService, AuthServiceError } from "../src/server/auth-service";
import { billingD1 } from "../src/server/billing-d1";
import { type BrowserApiServices, handleBrowserApi } from "../src/server/browser-api";
import { CompanySignInService } from "../src/server/company-sign-in";
import { D1AuthRepository } from "../src/server/d1-auth-repository";
import { ExtensionSignInService } from "../src/server/extension-sign-in";
import { resolveHostD1Truth } from "../src/server/host-d1";
import { isReadOnlySql, observedD1 } from "../src/server/observed-d1";
import { RemoteControlPlane } from "../src/server/remote-control-plane";
import { SessionCache } from "../src/server/session-cache";
import { SESSION_IDLE_TIMEOUT_MS } from "../src/server/session-policy";
import { createChecks, reportChecks } from "./e2e-checks";
import { localD1 } from "./local-d1";
import { migrated } from "./migrated-databases";
import { sqliteD1 } from "./sqlite-d1";
import { ticketKeys, tokenHash } from "./test-keys";

const ROOT = resolve(import.meta.dirname, "../../..");
const OUT_DIR = join(ROOT, ".openbot-build", "session-idle-expiry");
const DAY_MS = 86_400_000;
const HOUR_MS = 3_600_000;
const NOW = Date.now();
const USER_ID = "idle-expiry-user";

const SESSIONS = [
  { name: "used yesterday", token: "session-used-yesterday", lastUsedAt: NOW - DAY_MS, active: true },
  { name: "unused 179 days", token: "session-unused-179-days", lastUsedAt: NOW - 179 * DAY_MS, active: true },
  { name: "unused 181 days", token: "session-unused-181-days", lastUsedAt: NOW - 181 * DAY_MS, active: false },
  { name: "used 5 hours ago", token: "session-used-5-hours-ago", lastUsedAt: NOW - 5 * HOUR_MS, active: true },
  { name: "used 7 hours ago", token: "session-used-7-hours-ago", lastUsedAt: NOW - 7 * HOUR_MS, active: true },
] as const;
const PHONES = [
  { token: "phone-used-yesterday", lastUsedAt: NOW - DAY_MS, active: true },
  { token: "phone-unused-181-days", lastUsedAt: NOW - 181 * DAY_MS, active: false },
] as const;
const HOST_ID = "idle-expiry-host";
const DEVICE_KEY = "idle-expiry-device-key";

const { checks, check } = createChecks();

const local = await localD1("session-idle-expiry-e2e");

try {
  const database = local.database;
  if (process.env.HOST_D1_CAPTURE === "on")
    await database.prepare("UPDATE host_d1_capture SET enabled = 1 WHERE id = 1").run();
  await database
    .prepare("INSERT INTO users(id, identity_key, email, name, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?)")
    .bind(USER_ID, `e2e:${USER_ID}`, "idle@example.test", "Idle", NOW - 200 * DAY_MS, NOW - 200 * DAY_MS)
    .run();
  for (const session of [...SESSIONS, ...PHONES])
    await database
      .prepare(
        "INSERT INTO auth_sessions(id, user_id, token_hash, expires_at, created_at, last_used_at) VALUES (?, ?, ?, ?, ?, ?)",
      )
      .bind(
        session.token,
        USER_ID,
        tokenHash(session.token),
        8_640_000_000_000_000,
        NOW - 200 * DAY_MS,
        session.lastUsedAt,
      )
      .run();
  for (const phone of PHONES)
    await database
      .prepare(
        "INSERT INTO mobile_auth_sessions(session_id, user_id, device_id, device_name, platform, created_at) VALUES (?, ?, ?, ?, 'ios', ?)",
      )
      .bind(phone.token, USER_ID, `device-${phone.token}`, phone.token, NOW - 200 * DAY_MS)
      .run();
  await database
    .prepare(
      "INSERT INTO remote_hosts(host_id, owner_user_id, name, device_public_key, auth_epoch, created_at, updated_at) VALUES (?, ?, 'Studio', ?, 1, ?, ?)",
    )
    .bind(HOST_ID, USER_ID, DEVICE_KEY, NOW - 200 * DAY_MS, NOW - 200 * DAY_MS)
    .run();
  for (const session of [SESSIONS[0], SESSIONS[2]])
    await database
      .prepare(
        "INSERT INTO mobile_connect_links(link_hash, user_id, desktop_session_id, host_id, host_fingerprint, created_at) VALUES (?, ?, ?, ?, ?, ?)",
      )
      .bind(`link-${session.token}`, USER_ID, session.token, HOST_ID, tokenHash(DEVICE_KEY), NOW - 200 * DAY_MS)
      .run();

  const repository = new D1AuthRepository(database);
  check("idle limit is 180 days", SESSION_IDLE_TIMEOUT_MS === 180 * DAY_MS, SESSION_IDLE_TIMEOUT_MS);
  for (const session of SESSIONS) {
    const user = await Effect.runPromise(repository.authenticate(session.token, NOW));
    check(
      `${session.name}: ${session.active ? "accepted" : "refused"}`,
      session.active ? user?.id === USER_ID : user === null,
      user?.id ?? null,
    );
  }

  const listed = await Effect.runPromise(repository.listAccountSessions(USER_ID, SESSIONS[0].token, NOW));
  const listedIds = listed.map((session) => session.sessionId).sort();
  const expectedIds = [...SESSIONS, ...PHONES]
    .filter((session) => session.active)
    .map((session) => session.token)
    .sort();
  check(
    "device list leaves out the idle session",
    JSON.stringify(listedIds) === JSON.stringify(expectedIds),
    listedIds,
  );

  const phones = await Effect.runPromise(repository.listMobileAuthDevices(USER_ID, NOW, null));
  check(
    "phone list leaves out the idle phone session",
    JSON.stringify(phones.map((phone) => phone.sessionId)) === JSON.stringify([PHONES[0].token]),
    phones.map((phone) => phone.sessionId),
  );

  for (const [desktop, active] of [
    [SESSIONS[0], true],
    [SESSIONS[2], false],
  ] as const) {
    const redeemed = await Effect.runPromise(
      repository.redeemMobileConnectLink({
        linkHash: `link-${desktop.token}`,
        now: NOW,
        session: {
          id: `redeemed-${desktop.token}`,
          token: `redeemed-token-${desktop.token}`,
          expiresAt: 8_640_000_000_000_000,
        },
        device: { id: `redeemed-device-${desktop.token}`, name: "Phone", platform: "ios" },
      }),
    );
    check(
      `connect link of a desktop session ${desktop.name}: ${active ? "makes a phone session" : "refused"}`,
      active ? redeemed !== null : redeemed === null,
    );
  }

  const replaced = await Effect.runPromise(
    repository.replaceMobileConnectLink({
      linkHash: "link-replaced",
      desktopSessionToken: SESSIONS[1].token,
      userId: USER_ID,
      host: { hostId: HOST_ID, fingerprint: tokenHash(DEVICE_KEY) },
      createdAt: NOW,
    }),
  );
  const openLinks = await database
    .prepare("SELECT link_hash FROM mobile_connect_links WHERE user_id = ? AND revoked_at IS NULL")
    .bind(USER_ID)
    .all<{ link_hash: string }>();
  check(
    "a new connect link of an active desktop session is stored and closes the older links",
    replaced && JSON.stringify(openLinks.results.map((link) => link.link_hash)) === JSON.stringify(["link-replaced"]),
    { replaced, open: openLinks.results },
  );

  const usedAt = async (token: string) =>
    (
      await database
        .prepare("SELECT last_used_at FROM auth_sessions WHERE id = ?")
        .bind(token)
        .first<{ last_used_at: number }>()
    )?.last_used_at;
  const refreshed = await usedAt(SESSIONS[1].token);
  check("use of a session restarts its idle period", refreshed === NOW, refreshed);
  const recent = await usedAt(SESSIONS[3].token);
  const older = await usedAt(SESSIONS[4].token);
  check(
    "a session used in the last 6 hours keeps its last use, and an older one gets the new time",
    recent === SESSIONS[3].lastUsedAt && older === NOW,
    { recentHoursAgo: recent === undefined ? null : (NOW - recent) / HOUR_MS, olderIsNow: older === NOW },
  );

  const later = NOW + 179 * DAY_MS;
  const stillActive = await Effect.runPromise(repository.authenticate(SESSIONS[1].token, later));
  check("a used session stays active for 180 days after its last use", stillActive?.id === USER_ID);
  const expired = await Effect.runPromise(repository.authenticate(SESSIONS[0].token, NOW + 181 * DAY_MS));
  check("a session is refused 180 days after its last use", expired === null);

  const siteSql = "SELECT COUNT(*) AS count FROM site_operation_receipts WHERE operation = 'delete'";
  const lineCommentWriteSql = "WITH x AS (SELECT 1) -- it's\n DELETE FROM t WHERE a = 'b'";
  const blockCommentWriteSql = "WITH x AS (SELECT 1) /* it's */ DELETE FROM t WHERE a = 'b'";
  const quotedIdWriteSql = "WITH \"it's\" AS (SELECT 1) DELETE FROM t WHERE a = 'b'";
  const bracketIdWriteSql = "WITH [it's] AS (SELECT 1) DELETE FROM t WHERE a = 'b'";
  check(
    "isReadOnlySql treats SQL string literals as read-only and refuses writes hidden after apostrophes in comments or quoted identifiers",
    isReadOnlySql(siteSql) &&
      !isReadOnlySql(lineCommentWriteSql) &&
      !isReadOnlySql(blockCommentWriteSql) &&
      !isReadOnlySql(quotedIdWriteSql) &&
      !isReadOnlySql(bracketIdWriteSql) &&
      !isReadOnlySql("SELECT replace(scope, ':', '') FROM credit_grants") &&
      !isReadOnlySql("INSERT OR REPLACE INTO users(id) VALUES (?)") &&
      !isReadOnlySql("DELETE FROM auth_sessions WHERE id = ?"),
  );
  const transientOverload = (source: D1Database) => {
    let calls = 0;
    const wrapStmt = (stmt: D1PreparedStatement): D1PreparedStatement => ({
      bind: (...values) => wrapStmt(stmt.bind(...values)),
      first: async <T>(column?: string) => {
        calls += 1;
        if (calls === 1) throw new Error("D1_ERROR: D1 DB is overloaded");
        return column === undefined ? stmt.first<T>() : stmt.first<T>(column);
      },
      run: () => stmt.run(),
      all: () => stmt.all(),
      raw: stmt.raw.bind(stmt),
    });
    const wrapped: D1Database = {
      prepare: (query) => wrapStmt(source.prepare(query)),
      batch: (statements) => source.batch(statements),
      exec: (query) => source.exec(query),
      withSession: (constraint) => {
        const session = source.withSession(constraint);
        return {
          prepare: (query) => wrapStmt(session.prepare(query)),
          batch: (statements) => session.batch(statements),
          getBookmark: () => session.getBookmark(),
        };
      },
      dump: () => source.dump(),
    };
    return { database: wrapped, calls: () => calls };
  };
  const retrySite = transientOverload(database);
  const siteRow = await observedD1(retrySite.database).prepare(siteSql).first<{ count: number }>();
  check(
    "observedD1 retries transient D1 overload on literal 'delete' SELECT queries",
    retrySite.calls() === 2 && siteRow !== null,
    { siteCalls: retrySite.calls() },
  );
  const billingSql = migrated("migrations-billing");
  billingSql.exec(
    "UPDATE billing_d1_state SET truth = 'billing', closed = 0, reverse = 1, updated_at = 1, synced_at = 2 WHERE id = 1",
  );
  const retryBillingState = transientOverload(sqliteD1(billingSql));
  const billingRow = await billingD1({ DB: database, BILLING_DB: retryBillingState.database, BILLING_D1_MODE: "write" })
    .prepare("SELECT COUNT(*) AS count FROM credit_code_limits")
    .first<{ count: number }>();
  const hostSql = migrated("migrations-hosts");
  hostSql.exec(
    "UPDATE host_d1_state SET truth = 'host', closed = 0, reverse = 1, updated_at = 1, synced_at = 2 WHERE id = 1",
  );
  const retryHostState = transientOverload(sqliteD1(hostSql));
  const hostTruth = await resolveHostD1Truth(
    { DB: database, HOST_DB: retryHostState.database, HOST_D1_MODE: "write" },
    { fresh: true },
  );
  check(
    "split-D1 state reads go through observedD1 and recover from a transient overload",
    retryBillingState.calls() >= 2 && billingRow !== null && retryHostState.calls() === 2 && hostTruth === "host",
    { billingCalls: retryBillingState.calls(), hostCalls: retryHostState.calls(), hostTruth },
  );
  billingSql.close();
  hostSql.close();

  const authService = new AuthService({
    repository,
    delivery: null,
    exposeDevelopmentCode: true,
    accessTokenSecret: "a".repeat(64),
    now: () => NOW,
  });
  const issuedAccess = await Effect.runPromise(authService.issueAccessToken(SESSIONS[0].token));
  const renamed = await Effect.runPromise(authService.updateName(issuedAccess.accessToken, "Access Token User"));
  const recolored = await Effect.runPromise(authService.updateChatColor(issuedAccess.accessToken, "#3b82f6"));
  const reavatared = await Effect.runPromise(
    authService.updateAvatar(issuedAccess.accessToken, "https://openbot.test/avatar.png", null),
  );
  check(
    "oba1 access tokens are accepted on profile name, chat color, and avatar updates",
    issuedAccess.accessToken.startsWith("oba1.") &&
      renamed.name === "Access Token User" &&
      recolored.chatColor === "#3b82f6" &&
      reavatared.avatarUrl === "https://openbot.test/avatar.png",
    { name: renamed.name, chatColor: recolored.chatColor, avatarUrl: reavatared.avatarUrl },
  );

  const deletedUserId = "deleted-user-guard";
  const teamTicket = "deleted-team-ticket-1234567890abcdef";
  const serverClaim = "deleted-server-claim-1234567890abcdef";
  const companyCode = "deleted-company-code-1234567890abcdef";
  const verifier = "deleted-verifier-1234567890abcdef1234567890";
  const pollToken = "deleted-poll-token-1234567890abcdef123456";
  await database
    .prepare(
      "INSERT INTO users(id, identity_key, email, name, created_at, updated_at, deletion_scheduled_at) VALUES (?, ?, 'del@example.test', 'Del', ?, ?, ?)",
    )
    .bind(deletedUserId, `e2e:${deletedUserId}`, NOW - HOUR_MS, NOW - HOUR_MS, NOW - 1000)
    .run();
  await database
    .prepare(
      "INSERT INTO team_auth_tickets(ticket_hash, user_id, server_id, created_at, expires_at) VALUES (?, ?, 'srv-del', ?, ?)",
    )
    .bind(tokenHash(teamTicket), deletedUserId, NOW - 1000, NOW + HOUR_MS)
    .run();
  await database
    .prepare("INSERT INTO server_claims(claim_hash, user_id, created_at, expires_at) VALUES (?, ?, ?, ?)")
    .bind(tokenHash(serverClaim), deletedUserId, NOW - 1000, NOW + HOUR_MS)
    .run();
  await database
    .prepare(
      "INSERT INTO company_sign_in_codes(code_hash, user_id, client_challenge, created_at, expires_at) VALUES (?, ?, ?, ?, ?)",
    )
    .bind(tokenHash(companyCode), deletedUserId, tokenHash(verifier), NOW - 1000, NOW + HOUR_MS)
    .run();
  await database
    .prepare(
      `INSERT INTO extension_sign_in_requests(
         id, poll_token_hash, user_id, extension_id, client_challenge, match_number, choices,
         platform, status, created_at, expires_at, answered_at
       ) VALUES ('ext-del', ?, ?, 'abcdefghijklmnopabcdefghijklmnop', ?, 42, '10,42,88', 'macos', 'approved', ?, ?, ?)`,
    )
    .bind(tokenHash(pollToken), deletedUserId, tokenHash(verifier), NOW - 1000, NOW + HOUR_MS, NOW - 500)
    .run();
  await Effect.runPromise(repository.closeAccount(deletedUserId, NOW));
  const straySessionToken = "stray-deleted-session-1234567890abcdef";
  await database
    .prepare(
      "INSERT INTO auth_sessions(id, user_id, token_hash, expires_at, created_at, last_used_at) VALUES ('s-stray', ?, ?, ?, ?, ?)",
    )
    .bind(deletedUserId, tokenHash(straySessionToken), NOW + DAY_MS, NOW, NOW)
    .run();
  const deletedSessionAuth = await Effect.runPromise(repository.authenticate(straySessionToken, NOW + 1000));
  const deletedTeamTicket = await Effect.runPromise(
    repository.redeemTeamAuthTicket({ ticketHash: tokenHash(teamTicket), serverId: "srv-del", now: NOW + 1000 }),
  );
  const deletedServerClaim = await Effect.runPromise(
    repository.redeemServerClaim({
      claimHash: tokenHash(serverClaim),
      now: NOW + 1000,
      session: { id: "s-claim-del", token: "claim-del-tok-1234567890abcdef", expiresAt: NOW + DAY_MS },
    }),
  );
  const companyService = new CompanySignInService(
    { DB: database, COMPANY_SIGN_IN_SECRET: "a".repeat(64) },
    { now: () => NOW + 1000 },
  );
  const deletedCompanyExchange = await Effect.runPromise(
    Effect.result(companyService.exchange({ code: companyCode, codeVerifier: verifier })),
  );
  let extIssued = false;
  const extensionService = new ExtensionSignInService(
    { DB: database },
    {
      issueCode: () => {
        extIssued = true;
        return Effect.succeed({ code: "should-not-issue", expiresAt: NOW + HOUR_MS });
      },
      now: () => NOW + 1000,
    },
  );
  const deletedExtensionPoll = await Effect.runPromise(
    Effect.result(extensionService.poll({ pollToken, sourceIp: "198.51.100.1" })),
  );
  check(
    "soft-deleted accounts cannot authenticate, redeem tickets/claims/codes, or issue extension sign-in codes",
    deletedSessionAuth === null &&
      deletedTeamTicket === null &&
      deletedServerClaim === null &&
      deletedCompanyExchange._tag === "Failure" &&
      !extIssued &&
      (deletedExtensionPoll._tag === "Failure" || deletedExtensionPoll.success.status !== "approved"),
    {
      deletedSessionAuth,
      deletedTeamTicket,
      deletedServerClaim,
      deletedCompanyExchange: deletedCompanyExchange._tag,
      extIssued,
      deletedExtensionPoll: deletedExtensionPoll._tag === "Success" ? deletedExtensionPoll.success : "Failure",
    },
  );

  const cacheSql = migrated("migrations");
  const cacheNow = Date.now();
  cacheSql
    .prepare(
      "INSERT INTO users(id, identity_key, email, name, created_at, updated_at) VALUES ('cache-u1', 'email:u1@cache.test', 'u1@cache.test', 'U1', ?, ?), ('cache-u2', 'email:u2@cache.test', 'u2@cache.test', 'U2', ?, ?)",
    )
    .run(cacheNow, cacheNow, cacheNow, cacheNow);
  const browserTok = "browser-cache-tok-1234567890abcdef";
  const scimUserTok = "scim-cache-tok-1234567890abcdef";
  const scimSecret = "obscim_cache1234567890abcdef123456";
  cacheSql
    .prepare(
      "INSERT INTO auth_sessions(id, user_id, token_hash, expires_at, created_at, last_used_at) VALUES ('cs1', 'cache-u1', ?, ?, ?, ?), ('cs2', 'cache-u2', ?, ?, ?, ?)",
    )
    .run(
      tokenHash(browserTok),
      cacheNow + DAY_MS,
      cacheNow,
      cacheNow,
      tokenHash(scimUserTok),
      cacheNow + DAY_MS,
      cacheNow,
      cacheNow,
    );
  cacheSql
    .prepare(
      "INSERT INTO remote_hosts(host_id, owner_user_id, name, created_at, updated_at) VALUES ('cache-h1', 'cache-u1', 'CacheHost', 1, 1)",
    )
    .run();
  cacheSql
    .prepare(
      "INSERT INTO remote_memberships(membership_id, host_id, user_id, role, status, created_at, updated_at) VALUES ('cm-o', 'cache-h1', 'cache-u1', 'owner', 'active', 1, 1), ('cm-u2', 'cache-h1', 'cache-u2', 'member', 'active', 1, 1)",
    )
    .run();
  cacheSql
    .prepare(
      "INSERT INTO company_sign_in_connections(host_id, issuer, client_id, client_secret_ciphertext, enabled, updated_by_user_id, tested_at, scim_token_hash, created_at, updated_at) VALUES ('cache-h1', 'https://idp.test', 'cid', 'sec', 1, 'cache-u1', 1, ?, 1, 1)",
    )
    .run(tokenHash(scimSecret));
  cacheSql
    .prepare(
      "INSERT INTO company_sign_in_users(host_id, user_id, external_id, active, updated_at) VALUES ('cache-h1', 'cache-u2', 'ext-u2', 1, 1)",
    )
    .run();
  const cacheD1 = sqliteD1(cacheSql);
  const sessionCache = new SessionCache(cacheD1);
  const cachedRepo = new D1AuthRepository(cacheD1, { sessionCache });
  const cachedAuth = new AuthService({ repository: cachedRepo, delivery: null, now: () => cacheNow });
  const cachedPlane = new RemoteControlPlane(
    { DB: cacheD1, ...(await ticketKeys()) },
    { now: () => cacheNow, schedule: () => undefined },
  );
  await Effect.runPromise(cachedRepo.authenticate(browserTok, cacheNow, "fresh"));
  await Effect.runPromise(cachedRepo.authenticate(scimUserTok, cacheNow, "fresh"));
  const browserCachedBefore = await Effect.runPromise(
    sessionCache.lookup(`token:${tokenHash(browserTok)}`, cacheNow + 100),
  );
  const scimCachedBefore = await Effect.runPromise(
    sessionCache.lookup(`token:${tokenHash(scimUserTok)}`, cacheNow + 100),
  );
  const unused = (): never => {
    throw new Error("unused");
  };
  const browserServices: BrowserApiServices = {
    auth: cachedAuth,
    remote: cachedPlane,
    sessionStartTicket: () => false,
    companySignIn: unused,
    extensionSignIn: unused,
    hostLogo: unused,
    hosting: unused,
    customServerOffers: unused,
    inviteEmailDelivery: () => null,
    ownerTransferEmailDelivery: () => null,
    schedule: () => undefined,
    attribution: unused,
    billing: () => null,
    referrals: unused,
    accountDeletion: unused,
    avatarBucket: unused,
    hostedSites: unused,
    studioExplore: unused,
    enforceRemixRateLimit: () => Effect.void,
    sourceIp: () => "198.51.100.1",
    errorResponse: () => new Response(null, { status: 500 }),
  };
  const logoutResponse = await handleBrowserApi(
    new Request("https://openbot.test/api/browser/logout", {
      method: "POST",
      headers: {
        Cookie: `__Host-openbot-web=${browserTok}`,
        Origin: "https://openbot.test",
        "X-OpenBot-Browser": "1",
        "Content-Type": "application/json",
      },
      body: "{}",
    }),
    browserServices,
  );
  const cachedCompany = new CompanySignInService(
    { DB: cacheD1, COMPANY_SIGN_IN_SECRET: "a".repeat(64) },
    {
      now: () => cacheNow + 200,
      sessionCache,
      revokeMembership: (actor, hostId, membershipId) =>
        cachedPlane.changeMembership(actor, { hostId, membershipId, revoke: true }).pipe(Effect.asVoid),
    },
  );
  const scimConn = await Effect.runPromise(cachedCompany.scimConnection(scimSecret));
  await Effect.runPromise(cachedCompany.scimSetActive(scimConn, "cache-u2", false));
  const browserAfterLogout = await Effect.runPromise(cachedRepo.authenticate(browserTok, cacheNow + 1000, "fresh"));
  const scimAfterDeprovision = await Effect.runPromise(cachedRepo.authenticate(scimUserTok, cacheNow + 1000, "fresh"));
  check(
    "SessionCache forgets revoked sessions immediately after browser logout and SCIM deactivation",
    logoutResponse.status === 200 &&
      browserCachedBefore.cached !== null &&
      scimCachedBefore.cached !== null &&
      browserAfterLogout === null &&
      scimAfterDeprovision === null,
    {
      logoutStatus: logoutResponse.status,
      browserCachedBefore: browserCachedBefore.cached !== null,
      scimCachedBefore: scimCachedBefore.cached !== null,
      browserAfterLogout,
      scimAfterDeprovision,
    },
  );
  const failingLogoutTok = "browser-fail-forget-1234567890abcdef";
  cacheSql
    .prepare(
      "INSERT INTO auth_sessions(id, user_id, token_hash, expires_at, created_at, last_used_at) VALUES ('cs3', 'cache-u1', ?, ?, ?, ?)",
    )
    .run(tokenHash(failingLogoutTok), cacheNow + DAY_MS, cacheNow, cacheNow);
  const failingLogoutResponse = await handleBrowserApi(
    new Request("https://openbot.test/api/browser/logout", {
      method: "POST",
      headers: {
        Cookie: `__Host-openbot-web=${failingLogoutTok}`,
        Origin: "https://openbot.test",
        "X-OpenBot-Browser": "1",
        "Content-Type": "application/json",
      },
      body: "{}",
    }),
    {
      ...browserServices,
      auth: {
        ...cachedAuth,
        sessionEnded: () => Effect.fail(new AuthServiceError(500, "auth_failed", "cache forget failed")),
      },
    },
  );
  const failingLogoutCookie = failingLogoutResponse.headers.get("set-cookie") ?? "";
  const failingLogoutRevoked = cacheSql
    .prepare("SELECT revoked_at FROM auth_sessions WHERE id = 'cs3'")
    .get()?.revoked_at;
  check(
    "browser logout still succeeds and clears the cookie if sessionEnded fails after revocation",
    failingLogoutResponse.status === 200 &&
      failingLogoutCookie.includes("__Host-openbot-web=;") &&
      failingLogoutCookie.includes("Max-Age=0") &&
      failingLogoutRevoked !== null,
    { status: failingLogoutResponse.status, cookie: failingLogoutCookie, revokedAt: failingLogoutRevoked },
  );
  cacheSql.close();
} finally {
  await local.dispose();
}

if (!(await reportChecks(OUT_DIR, checks, { fields: { idleTimeoutMs: SESSION_IDLE_TIMEOUT_MS } }))) process.exit(1);
