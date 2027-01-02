import { Effect } from "effect";
import { net, session } from "electron";
import { PrivateSessionPool } from "../backend/private-session-pool";
import { isDefaultSessionConfigured } from "./session-configuration";

const ownConnectionSessions = new PrivateSessionPool("openbot-own-connection");

export function electronFetch(input: string | URL | Request, init?: RequestInit): Promise<Response> {
  const fetcher =
    !isDefaultSessionConfigured() && typeof session?.fromPartition === "function"
      ? session.fromPartition("openbot-http")
      : net;
  return fetcher.fetch(input instanceof URL ? input.href : input, init);
}

export async function sessionFetch(input: string | URL | Request, init?: RequestInit): Promise<Response> {
  return await withNetworkCode(electronFetch(input, { ...init, credentials: "omit", cache: "no-store" }));
}

export async function ownConnectionFetch(input: string, init?: RequestInit): Promise<Response> {
  const target = ownConnectionSessions.take();
  const release = () => Effect.runFork(ownConnectionSessions.release(target, []));
  try {
    const response = await withNetworkCode(target.fetch(input, { ...init, credentials: "omit", cache: "no-store" }));
    if (!response.body) {
      release();
      return response;
    }
    const { readable, writable } = new TransformStream<Uint8Array, Uint8Array>();
    void response.body.pipeTo(writable).then(release, release);
    return new Response(readable, response);
  } catch (error) {
    release();
    throw error;
  }
}

async function withNetworkCode(answer: Promise<Response>): Promise<Response> {
  try {
    return await answer;
  } catch (error) {
    if (!(error instanceof Error)) throw error;
    const code = /^net::(ERR_[A-Z0-9_]+)$/u.exec(error.message)?.[1];
    if (code === undefined) throw error;
    throw new TypeError("fetch failed", { cause: Object.assign(error, { code }) });
  }
}
