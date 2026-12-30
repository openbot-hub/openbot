import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { AGENT_PROVIDERS } from "@openbot/contracts/ipc";
import { sourceText } from "@openbot/i18n/source";
import { afterAll, describe, expect, it } from "vitest";
import { z } from "zod";
import { idleAgentBrowser } from "../../scripts/provider-fakes/host";
import { isIdle } from "../../scripts/wait-for";
import { AgentService } from "./agent-service";
import { AgentStore } from "./agent-store";
import { runCauseEffect } from "./effect-boundary";
import { IMAGE_OMITTED_PLACEHOLDER } from "./image-context-compaction";
import { MailboxStore } from "./mailbox-store";
import { OpenBotDatabase } from "./openbot-database";
import { requireProviderDriver } from "./provider-drivers";

const MODEL = "openrouter/fake/vision";
const tempRoots: string[] = [];

const FAKE_PI = `#!/usr/bin/env node
const fs = require("node:fs");
const path = require("node:path");
const { pathToFileURL } = require("node:url");

if (process.argv.includes("--version")) {
  process.stdout.write("1.1.0\\n");
  process.exit(0);
}

const argsOf = (flag) => {
  const values = [];
  for (let i = 2; i < process.argv.length; i += 1) {
    if (process.argv[i] === flag && process.argv[i + 1]) values.push(process.argv[i + 1]);
  }
  return values;
};

const logFile = process.env.FAKE_PI_LOG;
const dir = process.env.FAKE_PI_DIR;
const sessionFile = path.join(dir, "session-" + process.pid + "-" + Math.random().toString(36).slice(2) + ".jsonl");
fs.writeFileSync(sessionFile, JSON.stringify({ type: "session", id: path.basename(sessionFile), cwd: process.cwd() }) + "\\n");

const log = (entry) => fs.appendFileSync(logFile, JSON.stringify({ pid: process.pid, sessionFile, ...entry }) + "\\n");
const write = (record) => process.stdout.write(JSON.stringify(record) + "\\n");
const answer = (command, data = {}) => write({ type: "response", id: command.id, command: command.type, success: true, data });

const handlers = new Map();
const loadExtensions = async () => {
  const api = {
    on: (name, fn) => handlers.set(name, [...(handlers.get(name) ?? []), fn]),
    registerCommand: () => undefined,
    registerMcpServer: () => undefined,
  };
  for (const ext of argsOf("--extension")) {
    const mod = await import(pathToFileURL(ext).href);
    if (typeof mod.default === "function") mod.default(api);
  }
};

const runContextHooks = (messages) => {
  let current = messages;
  for (const fn of handlers.get("context_with_system") ?? []) {
    const res = fn({ messages: current });
    if (res && Array.isArray(res.messages)) current = res.messages;
  }
  return current;
};

const countImages = (messages) => {
  let total = 0;
  for (const msg of messages) {
    if (!Array.isArray(msg.content)) continue;
    for (const part of msg.content) {
      if (part && part.type === "image") total += 1;
    }
  }
  return total;
};

const history = [];
const model = { provider: "openrouter", id: "fake/vision", contextWindow: 128000, input: ["text", "image"] };

let ready = loadExtensions();

async function handle(command) {
  await ready;
  if (command.type === "get_state") {
    return answer(command, { sessionFile, model, thinkingLevel: "off", isStreaming: false, isCompacting: false });
  }
  if (command.type === "get_available_models") {
    return answer(command, { models: [{ ...model, name: "Fake vision", reasoning: false }] });
  }
  if (command.type === "get_messages") {
    return answer(command, { messages: [] });
  }
  if (command.type === "clear_queue") {
    return answer(command, { steering: [], followUp: [] });
  }
  if (command.type === "get_session_stats") {
    return answer(command, {
      tokens: { input: 10, output: 10, cacheRead: 0, cacheWrite: 0 },
      contextUsage: { tokens: 20, contextWindow: 128000 },
    });
  }
  if (command.type === "set_model") {
    return answer(command, model);
  }
  if (command.type === "set_thinking_level" || command.type === "set_auto_compaction" || command.type === "abort") {
    return answer(command, {});
  }
  if (command.type === "prompt") {
    const text = String(command.message ?? "");
    const currentText = text.split("--- current message ---").at(-1) ?? text;
    const images = Array.isArray(command.images) ? command.images : [];
    const userContent = [{ type: "text", text }, ...images];
    history.push({ role: "user", content: userContent });

    // Simulate a multi-step screenshot task that adds 6 tool-result screenshots in this turn.
    if (currentText.includes("TOOL_SCREENSHOTS")) {
      for (let i = 1; i <= 6; i += 1) {
        history.push({
          role: "toolResult",
          toolCallId: "shot-" + i,
          toolName: "screenshot",
          content: [
            { type: "text", text: "screenshot " + i },
            { type: "image", data: "IMG_" + i, mimeType: "image/jpeg" },
          ],
        });
      }
    }

    const prepared = runContextHooks(history);
    const sentImages = countImages(prepared);
    const isStubborn = currentText.includes("STUBBORN_LIMIT");
    const overLimit = isStubborn || sentImages > 3;

    log({ event: "prompt", text, promptImages: images.length, sentImages, overLimit });
    answer(command, { disposition: "started" });

    if (currentText.includes("TOOL_SCREENSHOTS")) {
      write({
        type: "tool_execution_start",
        toolCallId: "shot-1",
        toolName: "screenshot",
        args: {},
      });
      write({
        type: "tool_execution_end",
        toolCallId: "shot-1",
        toolName: "screenshot",
        isError: false,
        result: { content: [{ type: "text", text: "ok" }] },
      });
    }

    if (overLimit) {
      write({
        type: "message_end",
        message: {
          role: "assistant",
          stopReason: "error",
          errorMessage: "At most 3 images may be provided in one request.",
          content: [],
        },
      });
      write({ type: "agent_settled" });
      return;
    }

    write({
      type: "message_end",
      message: {
        role: "assistant",
        stopReason: "stop",
        content: [{ type: "text", text: "Completed with " + sentImages + " images." }],
        usage: { input: 10, output: 10, cacheRead: 0, cacheWrite: 0 },
      },
    });
    write({ type: "agent_settled" });
    return;
  }
  answer(command, {});
}

let buffer = "";
process.stdin.setEncoding("utf8");
process.stdin.on("data", (chunk) => {
  buffer += chunk;
  let nl;
  while ((nl = buffer.indexOf("\\n")) >= 0) {
    const line = buffer.slice(0, nl);
    buffer = buffer.slice(nl + 1);
    if (line.trim()) void handle(JSON.parse(line));
  }
});
`;

const loggedPromptSchema = z.object({
  sessionFile: z.string(),
  event: z.string(),
  text: z.string(),
  promptImages: z.number(),
  sentImages: z.number(),
  overLimit: z.boolean(),
});
type LoggedPrompt = z.infer<typeof loggedPromptSchema>;

async function waitFor(predicate: () => boolean, timeoutMs = 15_000): Promise<void> {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    if (predicate()) return;
    await new Promise((resolve) => setTimeout(resolve, 25));
  }
  throw new Error("Timed out waiting for agent turn.");
}

function readLog(logPath: string): LoggedPrompt[] {
  try {
    return readFileSync(logPath, "utf8")
      .split("\n")
      .filter(Boolean)
      .flatMap((line) => {
        const parsed = loggedPromptSchema.safeParse(JSON.parse(line));
        return parsed.success && parsed.data.event === "prompt" ? [parsed.data] : [];
      });
  } catch {
    return [];
  }
}

afterAll(async () => {
  await Promise.all(tempRoots.map((root) => rm(root, { recursive: true, force: true })));
});

describe("image-count limit fresh-session retry", () => {
  it("prunes excess user images and tightens Pi image compaction on retry instead of failing with imageCountLimitRepeated", async () => {
    const root = await mkdtemp(join(tmpdir(), "openbot-image-limit-retry-"));
    tempRoots.push(root);
    const home = join(root, "home");
    const piDirectory = join(root, "pi-agent");
    const userData = join(root, "user-data");
    const fakePi = join(root, "bin", "pi");
    const logPath = join(root, "pi.jsonl");
    mkdirSync(home, { recursive: true });
    mkdirSync(piDirectory, { recursive: true });
    mkdirSync(userData, { recursive: true });
    mkdirSync(join(root, "bin"), { recursive: true });
    writeFileSync(join(piDirectory, "auth.json"), JSON.stringify({ openrouter: { type: "api_key", key: "fake" } }));
    await writeFile(fakePi, FAKE_PI, { mode: 0o755 });

    const prevEnv = {
      HOME: process.env.HOME,
      PI_CODING_AGENT_DIR: process.env.PI_CODING_AGENT_DIR,
      OPENBOT_PI_PATH: process.env.OPENBOT_PI_PATH,
      FAKE_PI_LOG: process.env.FAKE_PI_LOG,
      FAKE_PI_DIR: process.env.FAKE_PI_DIR,
    };
    process.env.HOME = home;
    process.env.PI_CODING_AGENT_DIR = piDirectory;
    process.env.OPENBOT_PI_PATH = fakePi;
    process.env.FAKE_PI_LOG = logPath;
    process.env.FAKE_PI_DIR = root;

    const database = new OpenBotDatabase(userData);
    const store = new AgentStore(userData, home, database);
    const mailbox = new MailboxStore(userData, store.sharedRoot, store.database);
    const piClient = requireProviderDriver("pi").createClient(
      { executable: fakePi, version: "1.1.0", source: "managed" },
      10_000,
      {
        apiKey: () => null,
        customProviders: () => [],
        mcpServers: () => [],
        promptCacheTtl: () => "5m",
      },
    );
    const agents = new AgentService({
      store,
      mailbox,
      browser: idleAgentBrowser,
      preferredProvider: "pi",
      offProviders: AGENT_PROVIDERS.filter((provider) => provider !== "pi"),
      clientFactory: () => piClient,
      cacheExpiryCompaction: () => false,
      backgroundCompaction: () => false,
    });

    const send = async (agentId: string, text: string, imageNames: readonly string[] = []) => {
      const before = readLog(logPath).length;
      const paths = imageNames.map((name) => join(root, `${name}.jpg`));
      for (const path of paths) await writeFile(path, Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10]));
      const drafts = paths.length > 0 ? await runCauseEffect(mailbox.prepareAttachments(paths)) : [];
      const receipt = await runCauseEffect(
        agents.sendMessage({ agentId, text, attachmentDraftIds: drafts.map(({ id }) => id) }),
      );
      const deliveryId = receipt.deliveries[0]?.id;
      expect(deliveryId).toBeDefined();
      await waitFor(() => {
        const status = deliveryId ? mailbox.getDelivery(deliveryId)?.delivery.status : undefined;
        return (status === "completed" || status === "failed" || status === "interrupted") && isIdle(agents, agentId);
      });
      return {
        delivery: deliveryId ? mailbox.getDelivery(deliveryId)?.delivery : undefined,
        prompts: readLog(logPath).slice(before),
      };
    };

    try {
      await runCauseEffect(agents.initialize());
      const agent = await runCauseEffect(
        agents.createAgent({
          name: "Vision automation",
          description: "Tests image-count recovery.",
          avatarSeed: "image-limit-retry",
          avatarHue: null,
          provider: "pi",
          model: MODEL,
          initialMessage: "Hello.",
        }),
      );
      await waitFor(() => isIdle(agents, agent.id));

      // 1) Multi-step tool screenshot task hits the 3-image provider limit on session 1 (6 screenshots),
      //    then retries on a fresh Pi session with maxContextImages=3 so compaction keeps <=3 images and succeeds.
      const toolRetry = await send(agent.id, "TOOL_SCREENSHOTS scroll feed");
      expect(toolRetry.delivery?.status).toBe("completed");
      expect(toolRetry.prompts).toHaveLength(2);
      expect(toolRetry.prompts[0]?.overLimit).toBe(true);
      expect(toolRetry.prompts[0]?.sentImages).toBe(6);
      expect(toolRetry.prompts[1]?.overLimit).toBe(false);
      expect(toolRetry.prompts[1]?.sentImages).toBeLessThanOrEqual(3);
      expect(toolRetry.prompts[0]?.sessionFile).not.toBe(toolRetry.prompts[1]?.sessionFile);

      // Subsequent multi-image turn on the tightened session succeeds on the first try without another refusal.
      const followUp = await send(agent.id, "Compare five more screenshots", ["f1", "f2", "f3", "f4", "f5"]);
      expect(followUp.delivery?.status).toBe("completed");
      expect(followUp.prompts).toHaveLength(1);
      expect(followUp.prompts[0]?.sentImages).toBeLessThanOrEqual(3);

      // 2) On a fresh agent whose session starts at default highWater=12, a 5-image user message hits the
      //    3-image limit, prunes older localImage entries down to 3 with a placeholder on retry, and succeeds.
      const freshAgent = await runCauseEffect(
        agents.createAgent({
          name: "Prompt image pruning",
          description: "Tests prompt image pruning on fresh-session retry.",
          avatarSeed: "image-limit-prompt-retry",
          avatarHue: null,
          provider: "pi",
          model: MODEL,
          initialMessage: "Hello.",
        }),
      );
      await waitFor(() => isIdle(agents, freshAgent.id));
      const userImagesRetry = await send(freshAgent.id, "Compare all five screenshots", ["u1", "u2", "u3", "u4", "u5"]);
      expect(userImagesRetry.delivery?.status).toBe("completed");
      expect(userImagesRetry.prompts).toHaveLength(2);
      expect(userImagesRetry.prompts[0]?.promptImages).toBe(5);
      expect(userImagesRetry.prompts[1]?.promptImages).toBe(3);
      expect(userImagesRetry.prompts[1]?.text).toContain(IMAGE_OMITTED_PLACEHOLDER);

      // 3) Stubborn refusal still fails cleanly with error.provider.imageCountLimitRepeated after 1 retry,
      //    and clears one-shot retry prompt pruning before the next unrelated message.
      const stubborn = await send(agent.id, "STUBBORN_LIMIT always fail");
      expect(stubborn.delivery?.status).toBe("failed");
      expect(stubborn.prompts).toHaveLength(2);
      expect(stubborn.delivery?.error).toBe(sourceText("error.provider.imageCountLimitRepeated"));

      const afterStubborn = await send(agent.id, "Two fresh screenshots", ["a1", "a2"]);
      expect(afterStubborn.delivery?.status).toBe("completed");
      expect(afterStubborn.prompts).toHaveLength(1);
      expect(afterStubborn.prompts[0]?.promptImages).toBe(2);
      expect(afterStubborn.prompts[0]?.text).not.toContain(IMAGE_OMITTED_PLACEHOLDER);
    } finally {
      await runCauseEffect(agents.stop()).catch(() => {});
      database.close();
      for (const [key, value] of Object.entries(prevEnv)) {
        if (value === undefined) delete process.env[key];
        else process.env[key] = value;
      }
    }
  }, 30_000);
});
