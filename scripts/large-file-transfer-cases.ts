import assert from "node:assert/strict";
import { generateKeyPairSync, randomBytes, sign } from "node:crypto";
import { mkdir, readdir, readFile, writeFile } from "node:fs/promises";
import { createServer, type IncomingMessage, type ServerResponse } from "node:http";
import { basename, join } from "node:path";
import { TEAM_API_ROUTES } from "@openbot/contracts/team-api-routes";
import {
  ATTACHMENT_UPLOAD_PART_BYTES,
  ATTACHMENT_UPLOAD_PARTS_CAPABILITY,
  ATTACHMENT_UPLOAD_PARTS_ROUTES,
} from "@openbot/contracts/team-protocol/attachment-upload-parts-v1";
import { encodeTeamCapabilitiesV10 } from "@openbot/contracts/team-protocol/current";
import { TEAM_PROTOCOL_V10 } from "@openbot/contracts/team-protocol/v10";
import { sourceText } from "@openbot/i18n/source";
import { Effect, Fiber } from "effect";
import { TestClock } from "effect/testing";
import { runCauseEffect } from "../src/backend/effect-boundary";
import { AttachmentUploads } from "../src/main/attachment-uploads";
import { RelayFileTooLarge, resumePart, saveRangesTo } from "../src/main/remote-file-parts";
import { RemoteRequestError } from "../src/main/remote-server-errors";
import { RemoteWorkflowError } from "../src/main/remote-service-effects";
import { requestProtocol } from "../src/main/team-api/request-helpers";
import { fingerprint } from "../src/main/team-store";
import { digest } from "./attachment-e2e-fixture";

const GIB = 1024 ** 3;
const MINUTE = 60_000;
const SERVER_ID = "00000000-0000-4000-8000-000000000001";
const SERVER_NAME = "Transfer host";
const APP_VERSION = "1.0.0";
const ATTACHMENT_ID = "attachment-film";

const lost = () => new RemoteWorkflowError({ cause: new Error("The connection closed.") });
const answered = (status: number) =>
  new RemoteWorkflowError({ cause: new RemoteRequestError(status, `Status ${status}`) });
const onRelay = () => new RemoteWorkflowError({ cause: new RelayFileTooLarge() });

async function partOutcome(failure: () => RemoteWorkflowError, failsForMs: number) {
  let tries = 0;
  const part = Effect.gen(function* () {
    tries++;
    const now = yield* Effect.clockWith((clock) => clock.currentTimeMillis);
    if (now < failsForMs) return yield* failure();
    return "sent";
  });
  const outcome = await Effect.runPromise(
    Effect.gen(function* () {
      const fiber = yield* Effect.forkChild(resumePart(part).pipe(Effect.catch(() => Effect.succeed("failed"))));
      yield* TestClock.adjust(30 * MINUTE);
      return yield* Fiber.join(fiber);
    }).pipe(Effect.provide(TestClock.layer())),
  );
  return { outcome, tries };
}

export async function checkResumeLimits() {
  assert.equal((await partOutcome(lost, 14 * MINUTE)).outcome, "sent");
  assert.equal((await partOutcome(lost, 20 * MINUTE)).outcome, "failed");
  assert.equal((await partOutcome(() => answered(503), 14 * MINUTE)).outcome, "sent");
  assert.equal((await partOutcome(onRelay, MINUTE / 2)).outcome, "sent");
  assert.equal((await partOutcome(onRelay, 5 * MINUTE)).outcome, "failed");
  assert.deepEqual(await partOutcome(() => answered(400), MINUTE), { outcome: "failed", tries: 1 });
  assert.deepEqual(await partOutcome(() => answered(500), 20 * MINUTE), { outcome: "failed", tries: 4 });
}

async function bodyOf(request: IncomingMessage): Promise<Buffer<ArrayBuffer>> {
  const chunks: Buffer[] = [];
  for await (const chunk of request) chunks.push(chunk);
  return Buffer.concat(chunks);
}

export async function checkLargeTransfers(root: string) {
  const { RemoteServerManager } = await import("../src/main/remote-server-manager");
  await mkdir(root, { recursive: true });
  const uploadsFolder = join(root, "host-uploads");
  const finished: string[] = [];
  const discarded: string[] = [];
  let finishGate: Promise<void> = Promise.resolve();
  const uploads = new AttachmentUploads(
    uploadsFolder,
    (path) =>
      Effect.promise(async () => {
        finished.push(digest(await readFile(path)));
        const id = `draft-${finished.length}`;
        await finishGate;
        return {
          id,
          name: basename(path),
          size: 1,
          kind: "file" as const,
          mimeType: "application/octet-stream",
          previewKind: "none" as const,
          previewUrl: null,
        };
      }),
    (draftId) => Effect.sync(() => void discarded.push(draftId)),
  );
  const film = randomBytes(2 * ATTACHMENT_UPLOAD_PART_BYTES + 4096);
  const keys = generateKeyPairSync("ed25519");
  const publicKey = keys.publicKey.export({ type: "spki", format: "pem" }).toString();
  const keyFingerprint = fingerprint(publicKey);
  const calls: string[] = [];
  const cuts = { part: 0, finish: 0, range: 0 };
  let holdParts = false;
  const cut = (kind: keyof typeof cuts, request: IncomingMessage) => {
    if (cuts[kind] === 0) return false;
    cuts[kind]--;
    request.socket.destroy();
    return true;
  };
  const answer = async (request: IncomingMessage, response: ServerResponse) => {
    const url = new URL(request.url ?? "/", "http://localhost");
    const body = await bodyOf(request);
    const json = (value: unknown) => {
      response.writeHead(200, { "Content-Type": "application/json" });
      response.end(JSON.stringify(value));
    };
    if (url.pathname === TEAM_API_ROUTES.compatibility)
      return json({
        appVersion: APP_VERSION,
        protocol: { minimum: TEAM_PROTOCOL_V10, maximum: TEAM_PROTOCOL_V10 },
        capabilities: [],
        ...(requestProtocol(request) === TEAM_PROTOCOL_V10
          ? encodeTeamCapabilitiesV10([ATTACHMENT_UPLOAD_PARTS_CAPABILITY])
          : {}),
      });
    if (url.pathname === TEAM_API_ROUTES.identity) {
      const challenge = url.searchParams.get("challenge") ?? "";
      return json({
        serverId: SERVER_ID,
        serverName: SERVER_NAME,
        challenge,
        fingerprint: keyFingerprint,
        publicKey,
        signature: sign(null, Buffer.from(challenge), keys.privateKey).toString("base64url"),
        logoVersion: null,
        enabledOnLaunch: true,
      });
    }
    if (url.pathname === ATTACHMENT_UPLOAD_PARTS_ROUTES.part) {
      const index = Number(url.searchParams.get("index"));
      calls.push(`part ${index}`);
      if (holdParts) return;
      const input = {
        uploadId: url.searchParams.get("uploadId") ?? "",
        index,
        sha256: url.searchParams.get("sha256") ?? "",
      };
      const received = await Effect.runPromise(uploads.writePart(input, async () => body, "member"));
      return index === 1 && cut("part", request) ? undefined : json(received);
    }
    if (url.pathname === TEAM_API_ROUTES.attachment(ATTACHMENT_ID)) {
      const start = Number(url.searchParams.get("offset"));
      calls.push(`range ${start / ATTACHMENT_UPLOAD_PART_BYTES}`);
      if (start > 0 && cut("range", request)) return;
      response.writeHead(200, { "Content-Type": "application/octet-stream" });
      response.end(film.subarray(start, start + Number(url.searchParams.get("length"))));
      return;
    }
    if (url.pathname.startsWith("/v1/attachment-uploads/")) {
      const input = JSON.parse(body.toString("utf8"));
      calls.push(basename(url.pathname));
      if (url.pathname === ATTACHMENT_UPLOAD_PARTS_ROUTES.begin)
        return json(await Effect.runPromise(uploads.begin(input, "member")));
      if (url.pathname === ATTACHMENT_UPLOAD_PARTS_ROUTES.abort) {
        await Effect.runPromise(uploads.abort(input.uploadId, "member"));
        return json({});
      }
      const draft = await Effect.runPromise(uploads.finish(input.uploadId, "member"));
      return cut("finish", request) ? undefined : json(draft);
    }
    response.writeHead(404, { "Content-Type": "application/json" });
    response.end(JSON.stringify({ error: "Not found." }));
  };
  const server = createServer((request, response) => {
    void answer(request, response).catch((error: unknown) => {
      response.writeHead(400, { "Content-Type": "application/json" });
      response.end(JSON.stringify({ error: error instanceof Error ? error.message : String(error) }));
    });
  });
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  const address = server.address();
  assert.ok(address && typeof address === "object");
  const unused = () => Effect.die(new Error("Not used by this check."));
  const manager = new RemoteServerManager(
    join(root, "remote-servers.json"),
    {
      encrypt: (value: string) => Buffer.from(value, "utf8"),
      decrypt: (value: Buffer) => value.toString("utf8"),
    },
    { createTeamAuthTicket: unused, getEmail: () => "e2e@example.invalid" },
    { appVersion: APP_VERSION },
  );
  let path: "direct" | "relay" = "direct";
  Object.assign(manager, { connectionPath: () => path });
  try {
    await runCauseEffect(manager.initialize());
    await runCauseEffect(
      manager.connectDevelopmentServer({
        serverId: SERVER_ID,
        serverName: SERVER_NAME,
        apiUrl: `http://127.0.0.1:${address.port}`,
        fingerprint: keyFingerprint,
        publicKey,
        username: "member",
        sessionToken: "session",
      }),
    );
    const source = join(root, "film.mov");
    await writeFile(source, film);
    const send = (size: number, requestId?: string) =>
      runCauseEffect(manager.uploadAttachmentInParts({ path: source, name: "film.mov", size }, SERVER_ID, requestId));

    cuts.part = 1;
    cuts.finish = 1;
    const draft = await send(film.length);
    assert.equal(draft.id, "draft-1");
    assert.deepEqual(finished, [digest(film)]);
    assert.deepEqual(calls, ["begin", "part 0", "part 1", "part 1", "part 2", "finish", "finish"]);

    path = "relay";
    await send(film.length);
    calls.length = 0;
    const relayRefuses = { message: sourceText("error.remote.relayFileTooLarge") };
    await assert.rejects(send(GIB + 1), relayRefuses);
    const destination = join(root, "download.mov");
    await writeFile(destination, "my own file");
    const save = (size: number) =>
      runCauseEffect(manager.saveAttachmentTo(destination, ATTACHMENT_ID, SERVER_ID, size));
    await assert.rejects(save(GIB + 1), relayRefuses);
    assert.deepEqual(calls, []);
    assert.equal(await readFile(destination, "utf8"), "my own file");

    path = "direct";
    cuts.range = 1;
    await save(film.length);
    assert.equal(digest(await readFile(destination)), digest(film));
    assert.deepEqual(calls, ["range 0", "range 1", "range 1", "range 2"]);

    const stoppableSend = (importId: string) =>
      runCauseEffect(
        manager.stoppable(
          SERVER_ID,
          importId,
          manager.uploadAttachmentInParts({ path: source, name: "film.mov", size: film.length }, SERVER_ID),
        ),
      );
    const waitFor = async (ready: () => boolean | Promise<boolean>) => {
      const deadline = Date.now() + 10_000;
      while (!(await ready())) {
        assert.ok(Date.now() < deadline, `The transfer did not reach the expected state: ${calls.join()}`);
        await new Promise((resolve) => setImmediate(resolve));
      }
    };
    const aborts = () => calls.filter((call) => call === "abort").length;

    calls.length = 0;
    const finishHeld = Promise.withResolvers<void>();
    finishGate = finishHeld.promise;
    const stoppedInFinish = assert.rejects(stoppableSend("import-0"), { message: "The download was stopped." });
    await waitFor(() => finished.length === 3);
    manager.stopTransfer("import-0", SERVER_ID);
    await stoppedInFinish;
    await waitFor(() => aborts() === 1);
    assert.deepEqual(discarded, []);
    finishHeld.resolve();
    await waitFor(() => discarded.length === 1);
    assert.deepEqual(discarded, ["draft-3"]);
    assert.deepEqual(await readdir(uploadsFolder), []);

    calls.length = 0;
    holdParts = true;
    const stoppedByPerson = assert.rejects(stoppableSend("import-1"), { message: "The download was stopped." });
    const stoppedByQuit = assert.rejects(stoppableSend("import-2"), {
      message: sourceText("error.remote.connectionCancelled"),
    });
    await waitFor(() => calls.filter((call) => call === "part 0").length === 2);
    assert.equal(manager.hasActiveTransfers(), true);
    manager.stopTransfer("import-1", SERVER_ID);
    await stoppedByPerson;
    await waitFor(async () => (await readdir(uploadsFolder)).length === 1);
    assert.equal(aborts(), 1);
    assert.equal(manager.hasActiveTransfers(), true);
    await runCauseEffect(manager.stop());
    await stoppedByQuit;
    assert.equal(aborts(), 2);
    assert.deepEqual(await readdir(uploadsFolder), []);
    assert.equal(manager.hasActiveTransfers(), false);

    await assert.rejects(
      runCauseEffect(saveRangesTo(destination, Number.MAX_SAFE_INTEGER, () => Effect.die("No space"))),
      { message: sourceText("error.kind.storage") },
    );
    assert.equal(digest(await readFile(destination)), digest(film));
    assert.deepEqual(
      (await readdir(root)).filter((name) => name.startsWith(".openbot-save-")),
      [],
    );
  } finally {
    await runCauseEffect(manager.stop());
    server.closeAllConnections();
    server.close();
  }
}
