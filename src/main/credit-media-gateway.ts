import {
  CREDIT_MEDIA_REQUEST_PART,
  type CreditMediaJobRequest,
  parseCreditMediaBalance,
  parseCreditMediaCatalog,
  parseCreditMediaJob,
} from "@openbot/contracts/credit-media";
import { sourceText } from "@openbot/i18n/source";
import { Clock, Effect, Semaphore } from "effect";
import {
  type CreditMediaGateway,
  CreditMediaGatewayFailed,
  type CreditMediaUpload,
} from "../backend/workflows/credit-media";
import type { CentralAuthOperationError } from "./central-auth-effects";
import type { CentralAuthManager } from "./central-auth-manager";

const JSON_TIMEOUT_MS = 30_000;
const SUBMIT_TIMEOUT_MS = 120_000;
const OUTPUT_TIMEOUT_MS = 300_000;
const HOST_RECOVERY_INTERVAL_MS = 60_000;

type CreditMediaAuth = Pick<
  CentralAuthManager,
  "hasSession" | "hostSiteCredential" | "requestAuthorized" | "downloadAuthorized" | "requestAsHost" | "downloadAsHost"
>;

export interface CreditMediaGatewayOptions {
  auth: CreditMediaAuth;
  hostId: () => string | null;
  serverWallet: boolean;
  registerHost?: (hostId: string) => Effect.Effect<"registered" | "removed" | "unavailable">;
}

type Payer = { kind: "personal" } | { kind: "server"; hostId: string };

function invalidResponse(): never {
  throw new Error(sourceText("error.workflow.mediaFailed"));
}

function decodeWith<T>(parse: (value: unknown) => T | null) {
  return (value: unknown): T => parse(value) ?? invalidResponse();
}

function causeStatus(cause: unknown): number {
  if (typeof cause !== "object" || cause === null || !("status" in cause)) return 0;
  return typeof cause.status === "number" ? cause.status : 0;
}

function causeCode(cause: unknown): string {
  if (typeof cause !== "object" || cause === null || !("code" in cause)) return "";
  return typeof cause.code === "string" ? cause.code : "";
}

function causeMessage(cause: unknown): string {
  if (causeStatus(cause) > 0 && cause instanceof Error && cause.message) return cause.message;
  return sourceText("error.workflow.mediaFailed");
}

function toGatewayFailed(error: CentralAuthOperationError) {
  return new CreditMediaGatewayFailed({
    message: causeMessage(error.cause),
    status: causeStatus(error.cause),
    code: causeCode(error.cause),
  });
}

function jobPath(jobId: string) {
  return `/v1/media/jobs/${encodeURIComponent(jobId)}/`;
}

function submitBody(request: CreditMediaJobRequest, inputs: readonly CreditMediaUpload[]) {
  const form = new FormData();
  form.set(CREDIT_MEDIA_REQUEST_PART, JSON.stringify(request));
  for (const input of inputs)
    form.append(input.role, new Blob([Uint8Array.from(input.bytes)], { type: input.mimeType }), input.role);
  return form;
}

export function createCreditMediaGateway(options: CreditMediaGatewayOptions): CreditMediaGateway {
  const { auth, hostId, serverWallet } = options;
  const serverPayer = (): Payer | null => {
    const id = hostId();
    return id && auth.hostSiteCredential(id) ? { kind: "server", hostId: id } : null;
  };
  const personalPayers = (): Payer[] => (!serverWallet && auth.hasSession() ? [{ kind: "personal" }] : []);
  const personal = gatewayFor(options, personalPayers);
  return {
    ...gatewayFor(options, () => {
      const server = serverPayer();
      return server ? [server, ...personalPayers()] : personalPayers();
    }),
    personal: { ...personal, available: () => serverPayer() !== null && personal.available() },
  };
}

function gatewayFor(options: CreditMediaGatewayOptions, payers: () => Payer[]): CreditMediaGateway {
  const { auth, hostId, serverWallet, registerHost } = options;
  const registration = Semaphore.makeUnsafe(1);
  let lastAttempt: { id: string; until: number; removed: boolean } | undefined;
  const rejected = (failure: CreditMediaGatewayFailed) =>
    failure.status === 401 && failure.code === "host_unauthorized";
  const recoveryFailed = (removed = false) =>
    new CreditMediaGatewayFailed({
      message: removed ? sourceText("error.remote.hostRemoved") : sourceText("error.billing.mediaServerReconnect"),
      status: 401,
      code: "host_unauthorized",
    });

  const recover = Effect.fn("CreditMedia.recoverHost")(
    function* (id: string, rejectedToken: string) {
      if (serverWallet || !registerHost || !auth.hasSession() || hostId() !== id) return yield* recoveryFailed();
      const current = auth.hostSiteCredential(id);
      if (!current) return yield* recoveryFailed();
      if (current.machineToken !== rejectedToken) return;
      const now = yield* Clock.currentTimeMillis;
      if (lastAttempt?.id === id && now < lastAttempt.until) return yield* recoveryFailed(lastAttempt.removed);
      const result = yield* registerHost(id);
      lastAttempt = {
        id,
        until: (yield* Clock.currentTimeMillis) + HOST_RECOVERY_INTERVAL_MS,
        removed: result === "removed",
      };
      if (result !== "registered") return yield* recoveryFailed(result === "removed");
    },
    (operation) => registration.withPermit(operation),
  );
  const payer = (): Payer | null => payers()[0] ?? null;
  const noPayer = () =>
    new CreditMediaGatewayFailed({
      message: sourceText("error.auth.signInRequired"),
      status: 401,
      code: "unauthorized",
    });

  const call = <T, R>(
    current: Payer | null,
    send: (payer: Payer) => Effect.Effect<T, CentralAuthOperationError, R>,
  ): Effect.Effect<T, CreditMediaGatewayFailed, R> => {
    if (!current) return Effect.fail(noPayer());
    const attempt = () => send(current).pipe(Effect.mapError(toGatewayFailed));
    if (current.kind === "personal") return attempt();
    const id = current.hostId;
    return Effect.gen(function* () {
      const token = auth.hostSiteCredential(id)?.machineToken;
      const result = yield* Effect.result(attempt());
      if (result._tag === "Success") return result.success;
      if (!rejected(result.failure)) return yield* result.failure;
      if (!token) return yield* recoveryFailed();
      yield* recover(id, token);
      const fresh = auth.hostSiteCredential(id);
      if (!fresh || fresh.machineToken === token || hostId() !== id || !auth.hasSession())
        return yield* recoveryFailed();
      return yield* attempt().pipe(Effect.mapError((failure) => (rejected(failure) ? recoveryFailed() : failure)));
    });
  };

  const firstOwner = <T, R>(
    send: (payer: Payer) => Effect.Effect<T, CentralAuthOperationError, R>,
  ): Effect.Effect<T, CreditMediaGatewayFailed, R> => {
    const [current = null, ...others] = payers();
    return others.reduce(
      (attempt, other) =>
        attempt.pipe(
          Effect.catchIf(
            (failure) => failure.status === 404,
            () => call(other, send),
          ),
        ),
      call(current, send),
    );
  };

  const requestAs =
    <T>(path: string, init: RequestInit, decode: (value: unknown) => T, timeoutMs = JSON_TIMEOUT_MS) =>
    (current: Payer) =>
      current.kind === "server"
        ? auth.requestAsHost(current.hostId, path, init, decode, timeoutMs)
        : auth.requestAuthorized(path, init, decode, timeoutMs);

  const downloadAs = (path: string) => (current: Payer) =>
    current.kind === "server"
      ? auth.downloadAsHost(current.hostId, path, OUTPUT_TIMEOUT_MS)
      : auth.downloadAuthorized(path, OUTPUT_TIMEOUT_MS);

  const request = <T>(path: string, init: RequestInit, decode: (value: unknown) => T, timeoutMs = JSON_TIMEOUT_MS) =>
    call(payer(), requestAs(path, init, decode, timeoutMs));

  return {
    available: () => payer() !== null,
    catalog: () => request("/v1/media/models", { method: "GET" }, decodeWith(parseCreditMediaCatalog)),
    balance: () => request("/v1/media/balance", { method: "GET" }, decodeWith(parseCreditMediaBalance)),
    submit: (job, inputs) =>
      request(
        "/v1/media/jobs/",
        { method: "POST", body: submitBody(job, inputs) },
        decodeWith(parseCreditMediaJob),
        SUBMIT_TIMEOUT_MS,
      ),
    job: (jobId) => firstOwner(requestAs(jobPath(jobId), { method: "GET" }, decodeWith(parseCreditMediaJob))),
    output: (jobId, index) => firstOwner(downloadAs(`${jobPath(jobId)}outputs/${index}`)),
  };
}
