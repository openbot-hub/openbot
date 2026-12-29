import { createHash, randomBytes, randomUUID } from "node:crypto";
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import {
  decodeTeamProtocolV2FileChunk,
  decodeTeamProtocolV2FileControlFrame,
  encodeTeamProtocolV2FileChunk,
  encodeTeamProtocolV2Frame,
} from "@openbot/contracts/team-protocol/v2";
import { createRemoteFileReceiver } from "@openbot/team-client/file-download";
import { createRemoteFileSender } from "@openbot/team-client/file-upload";
import { Effect } from "effect";
import { describe, expect, it } from "vitest";
import { RemoteWorkflowError } from "./remote-service-effects";
import {
  isValidLocalFileHandoffRequest,
  LOCAL_FILE_HANDOFF_HEADER,
  localFileHandoffToken,
  registerLocalFileHandoff,
  takeLocalFileHandoff,
} from "./team-api/local-file-handoff";
import type { TeamWebRtcChannel } from "./team-webrtc-bridge";
import { TeamWebRtcFileTransfer } from "./team-webrtc-file-transfer";

function fakeRequest(remoteAddress: string | undefined, token: string | undefined) {
  return {
    socket: { remoteAddress },
    headers: token === undefined ? {} : { [LOCAL_FILE_HANDOFF_HEADER]: token },
  };
}

describe("local-file-handoff", () => {
  it("accepts only loopback requests with the current process token", () => {
    const token = localFileHandoffToken();
    expect(isValidLocalFileHandoffRequest(fakeRequest("127.0.0.1", token))).toBe(true);
    expect(isValidLocalFileHandoffRequest(fakeRequest("::1", token))).toBe(true);
    expect(isValidLocalFileHandoffRequest(fakeRequest("::ffff:127.0.0.1", token))).toBe(true);
    expect(isValidLocalFileHandoffRequest(fakeRequest("10.0.0.5", token))).toBe(false);
    expect(isValidLocalFileHandoffRequest(fakeRequest("127.0.0.1", "wrong-token"))).toBe(false);
    expect(isValidLocalFileHandoffRequest(fakeRequest("127.0.0.1", undefined))).toBe(false);
  });

  it("consumes registered handoffs once", () => {
    const id = registerLocalFileHandoff({
      path: "/tmp/example.bin",
      start: 0,
      size: 1024,
      mtimeMs: 123,
      fullFile: true,
      sha256: "a".repeat(64),
    });
    const taken = takeLocalFileHandoff(id);
    expect(taken).toEqual({
      path: "/tmp/example.bin",
      start: 0,
      size: 1024,
      mtimeMs: 123,
      fullFile: true,
      sha256: "a".repeat(64),
    });
    expect(takeLocalFileHandoff(id)).toBeNull();
  });
});

describe("parallel WebRTC file transfer", () => {
  it("reassembles out-of-order and overlapping chunks and defers file-complete on parallel lanes", async () => {
    const payload = randomBytes(180 * 1024);
    const sha256 = createHash("sha256").update(payload).digest("hex");
    const transferId = randomUUID();
    const receiver = createRemoteFileReceiver(
      () => Effect.void,
      () => true,
      () => null,
      () => undefined,
      () => false,
      () => undefined,
      () => true,
    );
    const release = receiver.allow(payload.byteLength, undefined, undefined, "req-1", true);
    try {
      await Effect.runPromise(
        receiver.receive(
          encodeTeamProtocolV2Frame(
            {
              version: 2,
              type: "file-open",
              transferId,
              name: "sample.bin",
              mimeType: "application/octet-stream",
              size: payload.byteLength,
              sha256,
              requestId: "req-1",
            },
            true,
          ),
          true,
        ),
      );
      const makeChunk = (offset: number, length: number) => {
        const encoded = encodeTeamProtocolV2FileChunk({
          transferId,
          offset,
          bytes: payload.subarray(offset, offset + length),
        });
        return encoded.buffer instanceof ArrayBuffer ? encoded.buffer : new Uint8Array(encoded).buffer;
      };
      await Effect.runPromise(receiver.receive(makeChunk(110 * 1024, 60 * 1024), true));
      await Effect.runPromise(receiver.receive(makeChunk(170 * 1024, 10 * 1024), true));
      await Effect.runPromise(receiver.receive(makeChunk(50 * 1024, 60 * 1024), true));
      await Effect.runPromise(
        receiver.receive(encodeTeamProtocolV2Frame({ version: 2, type: "file-complete", transferId }), true),
      );
      await Effect.runPromise(receiver.receive(makeChunk(0, 60 * 1024), true));
      const received = await Effect.runPromise(receiver.take(transferId));
      expect("bytes" in received && received.bytes !== undefined).toBe(true);
      if ("bytes" in received && received.bytes) {
        expect(Buffer.compare(Buffer.from(received.bytes), payload)).toBe(0);
      }
    } finally {
      release();
      receiver.clear();
    }
  });

  it("caps sender lead to 12 MiB during a stalled parallel lane on host download and client upload", async () => {
    const dir = await mkdtemp(join(tmpdir(), "openbot-parallel-window-"));
    const size = 20 * 1024 * 1024;
    const payload = randomBytes(size);
    const sha256 = createHash("sha256").update(payload).digest("hex");
    const filePath = join(dir, "big.bin");
    await writeFile(filePath, payload);
    try {
      const dataListeners = new Set<(peerId: string, channel: TeamWebRtcChannel, data: string | ArrayBuffer) => void>();
      const disconnectedListeners = new Set<(peerId: string) => void>();
      let lastAcked = 0;
      let maxAheadBytes = 0;
      let chunksSeen = 0;
      let stalledChunk: ArrayBuffer | null = null;
      let released = false;
      let stallTimer: ReturnType<typeof setTimeout> | null = null;
      let receiverError: Error | null = null;

      const receiver = createRemoteFileReceiver(
        (frame) =>
          Effect.sync(() => {
            const parsed = decodeTeamProtocolV2FileControlFrame(frame);
            if (parsed.type === "file-ack") lastAcked = parsed.receivedThrough;
            for (const fn of dataListeners) fn("peer-1", "files", frame);
          }),
        () => true,
        () => null,
        () => undefined,
        () => false,
        () => undefined,
        () => true,
      );
      const releaseAllow = receiver.allow(size, undefined, undefined, undefined, true);
      let chain = Promise.resolve();
      const deliver = (data: string | ArrayBuffer) => {
        chain = chain.then(async () => {
          if (receiverError) return;
          try {
            await Effect.runPromise(receiver.receive(data));
          } catch (error) {
            receiverError = error instanceof Error ? error : new Error(String(error));
          }
        });
        return chain;
      };
      const send: ConstructorParameters<typeof TeamWebRtcFileTransfer>[0]["send"] = (_peerId, _channel, data) =>
        Effect.tryPromise({
          try: async () => {
            if (typeof data !== "string") {
              chunksSeen += 1;
              const { offset } = decodeTeamProtocolV2FileChunk(data);
              maxAheadBytes = Math.max(maxAheadBytes, offset - lastAcked);
              if (chunksSeen === 4 && !released) {
                stalledChunk = data;
                stallTimer = setTimeout(() => {
                  released = true;
                  if (stalledChunk) {
                    const held = stalledChunk;
                    stalledChunk = null;
                    void deliver(held);
                  }
                }, 80);
                return;
              }
            }
            await deliver(data);
            if (receiverError) throw receiverError;
          },
          catch: (cause) => new RemoteWorkflowError({ cause }),
        });
      const bridge: ConstructorParameters<typeof TeamWebRtcFileTransfer>[0] = {
        send,
        sendBatch: (peerId, channel, items) =>
          Effect.gen(function* () {
            for (const item of items) {
              yield* send(peerId, channel, item);
              yield* Effect.sleep(0);
            }
          }),
        disconnectPeer: () => Effect.void,
        hasParallelLanes: () => true,
        on(event: "data" | "disconnected", listener: never) {
          if (event === "data") dataListeners.add(listener);
          else disconnectedListeners.add(listener);
        },
        off(event: "data" | "disconnected", listener: never) {
          if (event === "data") dataListeners.delete(listener);
          else disconnectedListeners.delete(listener);
        },
      };

      const transfer = new TeamWebRtcFileTransfer(bridge, join(dir, "recv"), 10_000);
      transfer.setPeerAuthenticated("peer-1", true);
      try {
        const sent = await Effect.runPromise(
          transfer.sendLocalFile("peer-1", {
            path: filePath,
            start: 0,
            size,
            mtimeMs: 0,
            fullFile: true,
            sha256,
            name: "big.bin",
            mimeType: "application/octet-stream",
          }),
        );
        await chain;
        const got = await Effect.runPromise(receiver.take(sent.transferId));
        expect(receiverError).toBeNull();
        expect(maxAheadBytes).toBeLessThan(14 * 1024 * 1024);
        expect("bytes" in got && got.bytes?.byteLength === size).toBe(true);
      } finally {
        if (stallTimer) clearTimeout(stallTimer);
        releaseAllow();
        receiver.clear();
        await Effect.runPromise(transfer.stop());
      }

      let uploadAcked = 0;
      let uploadMaxAhead = 0;
      let uploadChunks = 0;
      let uploadHeld: ArrayBuffer | null = null;
      let uploadReleased = false;
      let uploadTimer: ReturnType<typeof setTimeout> | null = null;
      let uploadError: Error | null = null;
      const uploadReceiver = createRemoteFileReceiver(
        (frame) =>
          Effect.sync(() => {
            const parsed = decodeTeamProtocolV2FileControlFrame(frame);
            if (parsed.type === "file-ack") uploadAcked = parsed.receivedThrough;
            sender.receive(frame);
          }),
        () => true,
        () => null,
        () => undefined,
        () => false,
        () => undefined,
        () => true,
      );
      const releaseUpload = uploadReceiver.allow(size, undefined, undefined, undefined, true);
      let uploadChain = Promise.resolve();
      const deliverUpload = (data: string | ArrayBuffer) => {
        uploadChain = uploadChain.then(async () => {
          if (uploadError) return;
          try {
            await Effect.runPromise(uploadReceiver.receive(data));
          } catch (error) {
            uploadError = error instanceof Error ? error : new Error(String(error));
          }
        });
        return uploadChain;
      };
      const sender = createRemoteFileSender(
        (data) =>
          Effect.tryPromise({
            try: async () => {
              if (typeof data !== "string") {
                uploadChunks += 1;
                const { offset } = decodeTeamProtocolV2FileChunk(data);
                uploadMaxAhead = Math.max(uploadMaxAhead, offset - uploadAcked);
                if (uploadChunks === 4 && !uploadReleased) {
                  uploadHeld = data;
                  uploadTimer = setTimeout(() => {
                    uploadReleased = true;
                    if (uploadHeld) {
                      const held = uploadHeld;
                      uploadHeld = null;
                      void deliverUpload(held);
                    }
                  }, 80);
                  return;
                }
              }
              await deliverUpload(data);
              if (uploadError) throw uploadError;
            },
            catch: (cause) => cause,
          }),
        () => randomUUID(),
        undefined,
        () => true,
      );
      try {
        const id = await Effect.runPromise(
          sender.upload({
            name: "big.bin",
            mimeType: "application/octet-stream",
            base64: "",
            bytes: new Uint8Array(payload.buffer, payload.byteOffset, payload.byteLength),
            maxBytes: size,
          }),
        );
        await uploadChain;
        const got = await Effect.runPromise(uploadReceiver.take(id));
        expect(uploadError).toBeNull();
        expect(uploadMaxAhead).toBeLessThan(14 * 1024 * 1024);
        expect("bytes" in got && got.bytes?.byteLength === size).toBe(true);
      } finally {
        if (uploadTimer) clearTimeout(uploadTimer);
        releaseUpload();
        uploadReceiver.clear();
      }
    } finally {
      await rm(dir, { recursive: true, force: true });
    }
  });
});
