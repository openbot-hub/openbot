import assert from "node:assert/strict";
import { EventEmitter } from "node:events";
import { mkdirSync } from "node:fs";
import { chmod, mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { AGENT_PROVIDERS } from "@openbot/contracts/ipc";
import { sourceText } from "@openbot/i18n/source";
import { Effect } from "effect";
import type { AgentClient, DiagnosticOrigin } from "../src/backend/agent-client";
import {
  type AppServerNotification,
  type AppServerRequest,
  getString,
  type ResponseDecoder,
} from "../src/backend/protocol";
import { providerSync } from "../src/backend/provider-client-effects";
import { writeReport } from "./channel-e2e-support";
import { idleAgentBrowser as browser } from "./provider-fakes/host";

type GlideProvider = "claude" | "codex";
type Outcome = "answer" | "exit" | "draw-then-fail" | { message: string; causeCode?: string; codexErrorInfo?: string };

interface TurnReport {
  item?: { id: string; type: "agentMessage"; text: string };
  turn?: { id: string; status: "completed" | "failed"; error?: { message: string; codexErrorInfo?: string } };
  itemId?: string;
  delta?: string;
  message?: string;
  error?: { message: string; codexErrorInfo?: string };
  causeCode?: string;
  willRetry?: boolean;
}

const SONNET = "claude-sonnet-5-6";
const TERRA = "gpt-6.1-terra";
const PARTIAL_DRAWING = '{"mode":"done","marks":[["a","box",80,90,400,270]';
const root = await mkdtemp(join(tmpdir(), "openbot-glide-providers-"));
const home = join(root, "home");
const userData = join(root, "user-data");
mkdirSync(home, { recursive: true });
process.env.HOME = home;
process.env.CLAUDE_CONFIG_DIR = join(home, ".claude");
process.env.CODEX_HOME = join(home, ".codex");
for (const [name, variable, version] of [
  ["claude", "OPENBOT_CLAUDE_PATH", "2.1.354 (Claude Code)"],
  ["codex", "OPENBOT_CODEX_PATH", "codex-cli 0.167.2"],
] as const) {
  const executable = join(root, name);
  await writeFile(executable, `#!/bin/sh\necho "${version}"\n`);
  await chmod(executable, 0o755);
  process.env[variable] = executable;
}

const { AgentService } = await import("../src/backend/agent-service");
const { AgentStore } = await import("../src/backend/agent-store");
const { runCauseEffect } = await import("../src/backend/effect-boundary");
const { MailboxStore } = await import("../src/backend/mailbox-store");
const { OpenBotDatabase } = await import("../src/backend/openbot-database");

const outcomes: Record<GlideProvider, Outcome[]> = { claude: [], codex: [] };
const asked: GlideProvider[] = [];
let turns = 0;

interface ClientEvents {
  notification: [notification: AppServerNotification];
  request: [request: AppServerRequest];
  exit: [error: Error];
  diagnostic: [message: string, origin?: DiagnosticOrigin];
}

class ProviderStandIn extends EventEmitter<ClientEvents> implements AgentClient {
  readonly provider: GlideProvider;
  readonly imageInput = () => true;
  running = false;
  #threads = 0;

  constructor(provider: GlideProvider) {
    super();
    this.provider = provider;
  }

  start(): void {
    this.running = true;
  }

  stop() {
    return Effect.sync(() => {
      this.running = false;
    });
  }

  request<T>(method: string, params: unknown, decoder: ResponseDecoder<T>) {
    return providerSync(() => decoder(this.#reply(method, params)));
  }

  notify(): void {}

  respond(): void {}

  respondError(): void {}

  #reply(method: string, params: unknown) {
    switch (method) {
      case "account/read":
        return { account: { type: this.provider === "claude" ? "claude" : "chatgpt", email: "person@example.com" } };
      case "account/rateLimits/read":
        return { rateLimits: null, rateLimitsByLimitId: null };
      case "config/read":
        return { config: {}, layers: [] };
      case "model/list":
        return {
          data: [
            this.provider === "claude"
              ? { model: SONNET, displayName: "Sonnet 5.6" }
              : { model: TERRA, displayName: "GPT-6.1 Terra" },
          ],
        };
      case "thread/start":
        this.#threads += 1;
        return { thread: { id: `${this.provider}-${this.#threads}` } };
      case "turn/start":
        this.#answer(getString(params, "threadId") ?? "");
        return { turn: { id: `turn-${turns}` } };
      default:
        return {};
    }
  }

  #answer(threadId: string) {
    turns += 1;
    const turnId = `turn-${turns}`;
    asked.push(this.provider);
    const outcome = outcomes[this.provider].shift() ?? "answer";
    const send = (method: string, params: TurnReport) =>
      this.emit("notification", { method, params: { threadId, turnId, ...params } });
    const text = JSON.stringify({ mode: "done", reply: `From ${this.provider}.` });
    queueMicrotask(() => {
      if (outcome === "exit") {
        this.running = false;
        this.emit("exit", new Error("The process stopped."));
        return;
      }
      if (outcome === "answer") {
        send("item/completed", { item: { id: turnId, type: "agentMessage", text } });
        send("turn/completed", { turn: { id: turnId, status: "completed" } });
        return;
      }
      if (outcome === "draw-then-fail") send("item/agentMessage/delta", { itemId: turnId, delta: PARTIAL_DRAWING });
      const { message, ...reason } =
        outcome === "draw-then-fail" ? { message: "Overloaded", causeCode: "provider_unavailable" } : outcome;
      const { codexErrorInfo, ...params } = { codexErrorInfo: undefined, ...reason };
      const error = { message, ...(codexErrorInfo ? { codexErrorInfo } : {}) };
      send("error", { ...params, message, error, willRetry: false });
      send("turn/completed", { turn: { id: turnId, status: "failed", error } });
    });
  }
}

const database = new OpenBotDatabase(userData);
const store = new AgentStore(userData, home, database);
const service = () =>
  new AgentService({
    store,
    mailbox: new MailboxStore(userData, store.sharedRoot, store.database),
    browser,
    preferredProvider: "claude",
    offProviders: AGENT_PROVIDERS.filter((provider) => provider !== "claude" && provider !== "codex"),
    clientFactory: (provider) => {
      assert.ok(provider === "claude" || provider === "codex");
      return new ProviderStandIn(provider);
    },
  });

const checks: string[] = [];
const check = (name: string, actual: unknown, expected: unknown) => {
  assert.deepEqual(actual, expected, name);
  checks.push(name);
};

async function withService(
  test: (ask: (model?: string) => Promise<string>, refused: (model?: string) => Promise<string>) => Promise<void>,
) {
  outcomes.claude = [];
  outcomes.codex = [];
  const agents = service();
  try {
    await runCauseEffect(agents.initialize());
    const step = (model?: string) =>
      agents.screenAssistantStep({ prompt: "Open the settings.", ...(model ? { model } : {}) }, () => undefined);
    await test(
      async (model) => {
        asked.length = 0;
        return (await runCauseEffect(step(model))).model;
      },
      async (model) => {
        asked.length = 0;
        return runCauseEffect(
          step(model).pipe(
            Effect.match({
              onFailure: ({ cause }) => (cause instanceof Error ? cause.message : String(cause)),
              onSuccess: ({ model: answered }) => `Answer from ${answered}`,
            }),
          ),
        );
      },
    );
  } finally {
    await runCauseEffect(agents.stop());
  }
}

const OVERLOADED = { message: "API Error: 529 Overloaded", causeCode: "provider_unavailable" };
const SIGNED_OUT = { message: "Please run /login", causeCode: "authentication" };
let passed = false;
try {
  await withService(async (ask, refused) => {
    check("Automatic asks Claude first.", [await ask(), asked], [SONNET, ["claude"]]);
    outcomes.claude = [SIGNED_OUT];
    check("GPT answers when Claude is signed out.", [await ask(), asked], [TERRA, ["claude", "codex"]]);
    check("The next request goes directly to GPT.", [await ask(), asked], [TERRA, ["codex"]]);
    outcomes.codex = [{ message: "Selected model is at capacity.", codexErrorInfo: "serverOverloaded" }];
    check(
      "A failure of GPT does not go back to the signed-out Claude account.",
      [await refused(), asked],
      [sourceText("error.computerUse.overloaded"), ["codex"]],
    );
    check("When both had a failure, Glide tries Claude again.", [await ask(), asked], [SONNET, ["claude"]]);
  });
  await withService(async (ask, refused) => {
    outcomes.claude = [OVERLOADED];
    check(
      "A chosen model does not change to another provider.",
      [await refused(SONNET), asked],
      [sourceText("error.computerUse.overloaded"), ["claude"]],
    );
    outcomes.claude = [SIGNED_OUT];
    check(
      "A signed-out account tells the user to sign in.",
      [await refused(SONNET), asked],
      [sourceText("error.computerUse.signedOut"), ["claude"]],
    );
    check("A chosen model works again directly after a failure.", [await ask(SONNET), asked], [SONNET, ["claude"]]);
  });
  await withService(async (_ask, refused) => {
    outcomes.claude = [OVERLOADED];
    outcomes.codex = [{ message: "Your access token could not be refreshed.", codexErrorInfo: "unauthorized" }];
    check(
      "When both providers fail, the user sees the first failure.",
      [await refused(), asked],
      [sourceText("error.computerUse.overloaded"), ["claude", "codex"]],
    );
  });
  await withService(async (_ask, refused) => {
    outcomes.claude = ["draw-then-fail"];
    check(
      "After a part of a drawing was shown, no other provider starts again.",
      [await refused(), asked],
      [sourceText("error.computerUse.overloaded"), ["claude"]],
    );
  });
  await withService(async (ask) => {
    outcomes.claude = ["exit"];
    check("One stopped process does not change the provider.", [await ask(), asked], [SONNET, ["claude", "claude"]]);
  });
  await withService(async (_ask, refused) => {
    outcomes.claude = [{ message: "getaddrinfo ENOTFOUND api.example.com" }];
    check(
      "Without a network, the user sees the network message.",
      [await refused(), asked],
      [sourceText("error.computerUse.offline"), ["claude"]],
    );
  });
  passed = true;
} finally {
  database.close();
  writeReport("screen-assistant-providers", { passed, checks });
  await rm(root, { recursive: true, force: true });
}
process.stdout.write(`${JSON.stringify({ passed, checks: checks.length })}\n`);
