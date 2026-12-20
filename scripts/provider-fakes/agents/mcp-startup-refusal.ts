import { createHash } from "node:crypto";
import { type AcpHandler, logEntry, serveFakeAcpAgent } from "../acp-agent";

const offline: readonly string[] = JSON.parse(process.env.FAKE_OFFLINE ?? "[]");
let sessions = 0;

function harnessName(name: string): string {
  if (/^[A-Za-z0-9_-]{1,32}$/u.test(name)) return name;
  const slug =
    name
      .normalize("NFKD")
      .replace(/[^A-Za-z0-9_-]+/gu, "_")
      .replace(/^_+|_+$/gu, "")
      .slice(0, 20) || "server";
  return `${slug}_${createHash("sha256").update(name).digest("hex").slice(0, 8)}`.slice(0, 32);
}

const session: AcpHandler = (request, peer) => {
  const names = (request.params.mcpServers ?? []).map((server) => server.name);
  logEntry({ method: request.method, names });
  const down = names.find((name) => offline.includes(name));
  if (down !== undefined) {
    peer.fail(request, {
      code: -32603,
      message: "Internal error",
      data: { details: `mcp-client(${harnessName(down)}): initial connection or tool synchronization failed` },
    });
    return;
  }
  if (request.method === "session/new") {
    sessions += 1;
    peer.reply(request, { sessionId: `s-${sessions}` });
  } else {
    peer.reply(request, {});
  }
};

serveFakeAcpAgent({
  initialize: (request, peer) => {
    peer.reply(request, {
      protocolVersion: 1,
      agentInfo: { name: "fake", title: "mcp-startup-refusal", version: "1.0.0" },
      agentCapabilities: { loadSession: true },
    });
  },
  "session/new": session,
  "session/load": session,
  "session/prompt": (request, peer) => {
    peer.say(request.params.sessionId, "OK");
    peer.reply(request, { stopReason: "end_turn" });
  },
});
