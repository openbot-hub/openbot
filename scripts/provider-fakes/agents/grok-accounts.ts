import { copyFileSync, existsSync, readFileSync, rmSync } from "node:fs";
import { join } from "node:path";
import { serveFakeAcpAgent } from "../acp-agent";

if (process.argv.includes("--version")) {
  process.stdout.write("grok 2.0.25 (d45bc0d81417, public 1.0.116) [unified]\n");
  process.exit(0);
}
const signInFile = join(process.env.GROK_HOME ?? "", "auth.json");
if (process.argv.includes("login")) {
  copyFileSync(process.env.FAKE_NEXT_LOGIN ?? "", signInFile);
  process.exit(0);
}
if (process.argv.includes("logout")) {
  rmSync(signInFile, { force: true });
  process.exit(0);
}
const login = () => (existsSync(signInFile) ? JSON.parse(readFileSync(signInFile, "utf8")) : {});

serveFakeAcpAgent({
  initialize: (request, peer) =>
    peer.reply(request, {
      protocolVersion: 1,
      agentCapabilities: { loadSession: true },
      authMethods: [{ id: "cached_token", name: "cached_token" }],
    }),
  "_x.ai/auth/info": (request, peer) =>
    peer.reply(request, { methodId: "cached_token", email: login().fakeEmail ?? null, principalId: null }),
  "_x.ai/billing": (request, peer) => peer.fail(request, { code: -32601, message: "Method not found" }),
  "_x.ai/account/usage": (request, peer) =>
    peer.reply(request, {
      kind: "planUsage",
      period: "weekly",
      usedPercent: login().fakeUsedPercent,
      resetsAtMs: Date.now() + 86_400_000,
    }),
  "session/new": (request, peer) =>
    peer.reply(request, {
      sessionId: `grok-${process.pid}`,
      models: { availableModels: [{ modelId: "grok-4.7", name: "Grok 4.7" }], currentModelId: "grok-4.7" },
    }),
});
