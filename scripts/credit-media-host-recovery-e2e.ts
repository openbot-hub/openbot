import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { mkdir, writeFile } from "node:fs/promises";
import { resolve } from "node:path";
import { CREDIT_MEDIA_REQUEST_PART, parseCreditMediaJobRequest } from "@openbot/contracts/credit-media";
import { isDynamicRecord } from "@openbot/contracts/runtime-values";
import { sourceText } from "@openbot/i18n/source";
import { Effect } from "effect";
import { CentralAuthOperationError } from "../src/main/central-auth-effects";
import { createCreditMediaGateway } from "../src/main/credit-media-gateway";

interface MediaHost {
  stale: string;
  register(token: string): Effect.Effect<string, unknown>;
  authenticate(token: string): Effect.Effect<void, unknown>;
  remove(): Effect.Effect<void, unknown>;
  close(): void;
}

function isAccountFixture(value: unknown): value is { mediaHost(id: string): Promise<MediaHost> } {
  return isDynamicRecord(value) && typeof value.mediaHost === "function";
}

const fixture = await import(new URL("../apps/auth-api/scripts/credit-media-host.ts", import.meta.url).href);
assert.ok(isAccountFixture(fixture));
const hostId = "host-studio";
const host = await fixture.mediaHost(hostId);
const job = {
  jobId: randomUUID(),
  model: "image-one",
  prompt: "A boat",
  count: 1,
  duration: null,
  resolution: null,
  aspect: "1:1",
  audio: false,
};
let token = host.stale;
let registrations = 0;
let submissions = 0;
let requests = 0;
let signedIn = true;
let activeHost = hostId;
let refuseAgain = false;
let otherError = false;
const unexpected = (): never => {
  throw new Error("Unexpected personal payment request.");
};
const auth = {
  hasSession: () => signedIn,
  hostSiteCredential: (id: string) => (id === hostId ? { hostId, machineToken: token } : null),
  requestAuthorized: unexpected,
  downloadAuthorized: unexpected,
  requestAsHost: <T>(id: string, path: string, init: RequestInit, decode: (body: unknown) => T) =>
    Effect.gen(function* () {
      assert.equal(id, hostId);
      requests++;
      if (otherError)
        return yield* new CentralAuthOperationError({
          cause: Object.assign(new Error("Unauthorized"), { status: 401, code: "unauthorized" }),
        });
      if (init.method === "POST") {
        assert.ok(init.body instanceof FormData);
        const part = init.body.get(CREDIT_MEDIA_REQUEST_PART);
        assert.ok(typeof part === "string");
        assert.equal(parseCreditMediaJobRequest(JSON.parse(part))?.jobId, job.jobId);
      }
      yield* host
        .authenticate(refuseAgain ? host.stale : token)
        .pipe(Effect.mapError((cause) => new CentralAuthOperationError({ cause })));
      if (path === "/v1/media/balance") return decode({ wallet: "server", available: 10 });
      if (path === "/v1/media/models") return decode({ models: [] });
      if (init.method === "POST") submissions++;
      return decode({
        jobId: job.jobId,
        model: job.model,
        status: "processing",
        credits: 1,
        pollAfterSeconds: 1,
        outputs: [],
        failure: null,
        reason: null,
      });
    }),
  downloadAsHost: () =>
    host.authenticate(token).pipe(
      Effect.mapError((cause) => new CentralAuthOperationError({ cause })),
      Effect.as(new Uint8Array([1])),
    ),
};
function gateway(serverWallet = false) {
  return createCreditMediaGateway({
    auth,
    hostId: () => activeHost,
    serverWallet,
    registerHost: (id) =>
      Effect.gen(function* () {
        assert.equal(id, hostId);
        registrations++;
        const result = yield* Effect.result(host.register(token));
        if (result._tag === "Failure") {
          assert.ok(isDynamicRecord(result.failure) && result.failure.code === "host_removed");
          return "removed" as const;
        }
        token = result.success;
        return "registered" as const;
      }),
  });
}

const run = Effect.runPromise;
try {
  const media = gateway();
  const [balance, found] = await run(Effect.all([media.balance(), media.job(job.jobId)], { concurrency: "unbounded" }));
  assert.equal(balance.available, 10);
  assert.equal(found.jobId, job.jobId);
  assert.equal(registrations, 1);
  assert.equal(requests, 4);
  token = host.stale;
  const submitted = await run(gateway().submit(job, []));
  assert.equal(submitted.jobId, job.jobId);
  assert.equal(submissions, 1);
  assert.equal(requests, 6);
  token = host.stale;
  await run(gateway().catalog());
  token = host.stale;
  assert.equal((await run(gateway().output(job.jobId, 0))).byteLength, 1);
  assert.equal(registrations, 4);
  token = host.stale;
  otherError = true;
  assert.equal((await run(Effect.flip(gateway().balance()))).code, "unauthorized");
  otherError = false;
  signedIn = false;
  const reconnect = sourceText("error.billing.mediaServerReconnect");
  assert.equal((await run(Effect.flip(gateway().balance()))).message, reconnect);
  signedIn = true;
  assert.equal((await run(Effect.flip(gateway(true).balance()))).message, reconnect);
  const oldRequest = gateway().balance();
  activeHost = "another-host";
  assert.equal((await run(Effect.flip(oldRequest))).message, reconnect);
  activeHost = hostId;
  assert.equal(registrations, 4);
  refuseAgain = true;
  const refused = gateway();
  const before = requests;
  assert.equal((await run(Effect.flip(refused.balance()))).message, reconnect);
  assert.equal(requests - before, 2);
  assert.equal((await run(Effect.flip(refused.job(job.jobId)))).message, reconnect);
  assert.equal(registrations, 5);
  refuseAgain = false;
  await run(host.remove());
  assert.equal((await run(Effect.flip(gateway().balance()))).message, sourceText("error.remote.hostRemoved"));
  assert.equal(registrations, 6);
  const out = resolve(import.meta.dirname, "../.openbot-build/credit-media-host-recovery-e2e");
  await mkdir(out, { recursive: true });
  await writeFile(resolve(out, "report.json"), JSON.stringify({ passed: true, requests, registrations, submissions }));
  process.stdout.write("Media host recovery passed.\n");
} finally {
  host.close();
}
