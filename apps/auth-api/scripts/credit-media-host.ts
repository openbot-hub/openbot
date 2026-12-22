import { Effect } from "effect";
import { RemoteControlPlane } from "../src/server/remote-control-plane";
import { migratedDatabase } from "../test/sqlite-d1";
import { sqliteD1 } from "./sqlite-d1";

export async function mediaHost(hostId: string) {
  const database = migratedDatabase();
  database.exec(`
    INSERT INTO users(id, identity_key, email, created_at, updated_at)
    VALUES ('owner', 'email:owner@example.test', 'owner@example.test', 1, 1)
  `);
  const keys = await crypto.subtle.generateKey({ name: "ECDSA", namedCurve: "P-256" }, true, ["sign", "verify"]);
  const plane = new RemoteControlPlane({
    DB: sqliteD1(database),
    REMOTE_TICKET_PRIVATE_JWK: JSON.stringify({
      ...(await crypto.subtle.exportKey("jwk", keys.privateKey)),
      kid: "test",
    }),
    REMOTE_TICKET_PUBLIC_JWKS: JSON.stringify({
      keys: [{ ...(await crypto.subtle.exportKey("jwk", keys.publicKey)), kid: "test" }],
    }),
    REMOTE_TICKET_KEY_ID: "test",
  });
  const owner = {
    id: "owner",
    name: null,
    email: "owner@example.test",
    avatarUrl: null,
    analyticsEnabled: null,
    chatColor: null,
  };
  const register = (machineToken: string) =>
    plane
      .registerHost(owner, {
        hostId,
        name: "Studio",
        ownerMembershipId: "membership-owner",
        automatic: true,
        machineToken,
        rotateCredential: false,
      })
      .pipe(Effect.map((result) => result.machineToken ?? machineToken));
  const stale = await Effect.runPromise(register("initial"));
  await Effect.runPromise(register("replacement"));
  return {
    stale,
    register,
    authenticate: (token: string) => plane.authenticateHost(hostId, token).pipe(Effect.asVoid),
    remove: () => plane.removeOwnedHost(owner.id, hostId),
    close: () => database.close(),
  };
}
