import { createRequire } from "node:module";
import { dirname, join } from "node:path";
import type * as Ws from "ws";
import { z } from "zod";
import { rawDataSize, rawDataText } from "./ws-raw-data";

const requireModule = createRequire(import.meta.url);
const webSockets: typeof Ws = requireModule(join(dirname(requireModule.resolve("ws/package.json")), "index.js"));
export const MAX_PENDING_STREAM_BYTES = 1_048_576;
const MAX_PENDING_STREAM_FRAMES = 32;
const MAX_EARLY_HOST_FRAMES = 512;
export const VIDEO_FRAME_QUEUE_SIZE = 3;
export const AUDIO_SAMPLE_QUEUE_SIZE = 20;

export const streamSettingsSchema = z.object({
  bitrate_kbps: z.number().int().min(100).max(500_000),
  fps: z.number().int().min(1).max(480),
  width: z.number().int().min(2).max(8_192),
  height: z.number().int().min(2).max(8_192),
  play_audio_local: z.literal(false),
  supported_codecs: z.number().int().min(1),
  hdr: z.literal(false),
});
type StreamSettings = z.infer<typeof streamSettingsSchema>;

interface Frame {
  data: Ws.RawData | string;
  binary: boolean;
}

interface RemoteScreenStreamOptions {
  url: URL;
  headers: Record<string, string>;
  queueStart: (start: () => void) => void;
  onStarted: () => void;
  onHostMessage: (text: string) => void;
  onClose: (client: Ws.WebSocket | null) => void;
}

export class RemoteScreenStream {
  readonly #options: RemoteScreenStreamOptions;
  readonly #upstream: Ws.WebSocket;
  readonly #waitingForUpstream: Frame[] = [];
  readonly #earlyHostFrames: Frame[] = [];
  readonly #sentByHost = new Set<string>();
  #waitingBytes = 0;
  #earlyHostBytes = 0;
  #startAllowed = false;
  #startReported = false;
  #client: Ws.WebSocket | null = null;
  #closed = false;

  constructor(options: RemoteScreenStreamOptions) {
    this.#options = options;
    this.#upstream = new webSockets.WebSocket(options.url, { headers: options.headers });
    this.#upstream.once("open", () => {
      for (const frame of this.#waitingForUpstream.splice(0)) this.#upstream.send(frame.data, { binary: frame.binary });
      this.#waitingBytes = 0;
    });
    this.#upstream.on("message", (data, binary) => this.#receiveFromHost({ data, binary }));
    this.#upstream.once("close", () => this.close());
    this.#upstream.on("error", () => {
      this.#client?.close(1011, "Moonlight stream failed");
      this.close();
    });
  }

  prepare(hostId: number, appId: number): void {
    this.#sendAsHost("Init", {
      host_id: hostId,
      app_id: appId,
      video_frame_queue_size: VIDEO_FRAME_QUEUE_SIZE,
      audio_sample_queue_size: AUDIO_SAMPLE_QUEUE_SIZE,
    });
    this.#sendAsHost("SetTransport", "WebRTC");
  }

  start(settings: StreamSettings): void {
    this.#sendAsHost("StartStream", { settings });
  }

  attach(client: Ws.WebSocket): void {
    this.#client = client;
    client.on("message", (data, binary) => this.#receiveFromClient({ data, binary }));
    client.once("close", () => this.close());
    client.on("error", () => client.close(1011, "Moonlight stream failed"));
    for (const frame of this.#earlyHostFrames.splice(0)) client.send(frame.data, { binary: frame.binary });
    this.#earlyHostBytes = 0;
    this.#reportStarted();
  }

  close(): void {
    if (this.#closed) return;
    this.#closed = true;
    this.#client?.close();
    this.#upstream.close();
    this.#options.onClose(this.#client);
  }

  #sendAsHost(name: string, value: unknown): void {
    if (this.#closed || this.#sentByHost.has(name)) return;
    this.#sentByHost.add(name);
    this.#forward(name, { data: JSON.stringify({ [name]: value }), binary: false });
  }

  #receiveFromClient(frame: Frame): void {
    if (this.#closed) return;
    const name = frame.binary ? null : messageName(frame.data);
    if (name !== null && this.#sentByHost.delete(name)) return;
    this.#forward(name, frame);
  }

  #forward(name: string | null, frame: Frame): void {
    if (name !== "StartStream" || this.#startAllowed) {
      this.#sendToHost(frame);
      return;
    }
    this.#options.queueStart(() => {
      if (this.#closed) return;
      this.#startAllowed = true;
      this.#sendToHost(frame);
      this.#reportStarted();
    });
  }

  #sendToHost(frame: Frame): void {
    if (this.#upstream.readyState === webSockets.WebSocket.OPEN) {
      this.#upstream.send(frame.data, { binary: frame.binary });
      return;
    }
    if (this.#upstream.readyState !== webSockets.WebSocket.CONNECTING) return;
    this.#waitingBytes += frameSize(frame);
    if (this.#waitingForUpstream.length >= MAX_PENDING_STREAM_FRAMES || this.#waitingBytes > MAX_PENDING_STREAM_BYTES) {
      this.#client?.close(1009, "Moonlight stream initialization is too large");
      this.close();
      return;
    }
    this.#waitingForUpstream.push(frame);
  }

  #receiveFromHost(frame: Frame): void {
    if (!frame.binary) this.#options.onHostMessage(frameText(frame.data));
    const client = this.#client;
    if (client) {
      if (client.readyState === webSockets.WebSocket.OPEN) client.send(frame.data, { binary: frame.binary });
      return;
    }
    this.#earlyHostBytes += frameSize(frame);
    if (this.#earlyHostFrames.length >= MAX_EARLY_HOST_FRAMES || this.#earlyHostBytes > MAX_PENDING_STREAM_BYTES) {
      this.close();
      return;
    }
    this.#earlyHostFrames.push(frame);
  }

  #reportStarted(): void {
    if (this.#startReported || !this.#startAllowed || !this.#client || this.#closed) return;
    this.#startReported = true;
    this.#options.onStarted();
  }
}

function frameText(data: Ws.RawData | string): string {
  return typeof data === "string" ? data : rawDataText(data);
}

function frameSize({ data }: Frame): number {
  return typeof data === "string" ? Buffer.byteLength(data) : rawDataSize(data);
}

function messageName(data: Ws.RawData | string): string | null {
  return /^\s*\{\s*"(\w+)"\s*:/u.exec(frameText(data))?.[1] ?? null;
}
