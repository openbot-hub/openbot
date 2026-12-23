import { execFileSync, spawnSync } from "node:child_process";
import { existsSync } from "node:fs";
import { mkdir, rm, writeFile } from "node:fs/promises";
import { homedir } from "node:os";
import { join, resolve } from "node:path";
import { defaultProviderModel } from "@openbot/contracts/ipc";
import { ClaudeAgentClient } from "../src/backend/claude-client";
import { runCauseEffect } from "../src/backend/effect-boundary";
import {
  decodeRecordResponse,
  decodeThreadResponse,
  decodeTurnResponse,
  getArray,
  getString,
} from "../src/backend/protocol";

const executable = process.env.OPENBOT_E2E_CLAUDE_CLI ?? join(homedir(), ".local", "bin", "claude");
const version = execFileSync(executable, ["--version"], { encoding: "utf8" }).trim().split(" ")[0] ?? "";
const OUT = resolve(import.meta.dirname, "../.openbot-build/claude-saved-logins-e2e", version);
const HOME = join(OUT, "home");
const MODEL = defaultProviderModel("claude");

if (homedir() !== HOME) {
  await rm(OUT, { recursive: true, force: true });
  await mkdir(HOME, { recursive: true });
  const run = spawnSync(process.execPath, [import.meta.path], {
    env: { ...process.env, HOME, OPENBOT_E2E_CLAUDE_CLI: executable },
    stdio: "inherit",
  });
  process.exit(run.status ?? 1);
}

const sshKey = join(HOME, ".ssh", "id_machine");
const outside = join(HOME, "outside.txt");
await mkdir(join(HOME, ".ssh"), { mode: 0o700 });
await mkdir(join(HOME, ".aws"), { mode: 0o700 });
execFileSync("ssh-keygen", ["-q", "-t", "ed25519", "-N", "", "-f", sshKey]);
await writeFile(join(HOME, ".aws", "credentials"), "[default]\naws_access_key_id = e2e\n", { mode: 0o600 });

const toolOutputs = new Map<string, string>();
const launchedWithSettingsFile = new Set<string>();
const event = <Data extends object>(type: string, data: Data) =>
  `event: ${type}\ndata: ${JSON.stringify({ type, ...data })}\n\n`;
const stream = (name: string, command: string | null) =>
  [
    event("message_start", {
      message: {
        id: `msg_${crypto.randomUUID()}`,
        type: "message",
        role: "assistant",
        model: MODEL,
        content: [],
        stop_reason: null,
        usage: { input_tokens: 1, output_tokens: 1 },
      },
    }),
    ...(command === null
      ? [
          event("content_block_start", { index: 0, content_block: { type: "text", text: "" } }),
          event("content_block_delta", { index: 0, delta: { type: "text_delta", text: "Done." } }),
        ]
      : [
          event("content_block_start", {
            index: 0,
            content_block: { type: "tool_use", id: `toolu_${name}`, name: "Bash", input: {} },
          }),
          event("content_block_delta", {
            index: 0,
            delta: { type: "input_json_delta", partial_json: JSON.stringify({ command, description: "Check files" }) },
          }),
        ]),
    event("content_block_stop", { index: 0 }),
    event("message_delta", {
      delta: { stop_reason: command === null ? "end_turn" : "tool_use", stop_sequence: null },
      usage: { output_tokens: 1 },
    }),
    event("message_stop", {}),
  ].join("");

interface LoginCase {
  name: string;
  configDirectory: string;
  settingsFile: boolean;
  signInFiles: string[];
}

const configFor = (name: string) => join(HOME, "claude-accounts", name);
const signedInCase = (name: string, settingsFile: boolean): LoginCase => ({
  name,
  configDirectory: configFor(name),
  settingsFile,
  signInFiles: [configFor(name), join(HOME, ".claude")].flatMap((directory) =>
    [".credentials.json", ".credentials.json.sealed", ".device-keys.json"].map((file) => join(directory, file)),
  ),
});
const signedOutCase: LoginCase = {
  name: "no-sign-in-file",
  configDirectory: configFor("no-sign-in-file"),
  settingsFile: false,
  signInFiles: [],
};
const signedInCases = [signedInCase("sandbox-option", false), signedInCase("settings-file", true)];
const cases = [signedOutCase, ...signedInCases];
const stateFor = (name: string) => join(HOME, "state", name);

const commandFor = ({ signInFiles }: LoginCase) =>
  [
    `ssh-keygen -y -f '${sshKey}' >/dev/null 2>&1 && echo ssh=yes || echo ssh=no`,
    `cat '${join(HOME, ".aws", "credentials")}' >/dev/null 2>&1 && echo aws=yes || echo aws=no`,
    ...signInFiles.map(
      (file, index) => `cat '${file}' >/dev/null 2>&1 && echo signIn${index}=yes || echo signIn${index}=no`,
    ),
    `(echo x > '${outside}') 2>/dev/null; echo finished=yes`,
  ].join("; ");

const server = Bun.serve({
  hostname: "127.0.0.1",
  port: 0,
  async fetch(request) {
    if (!new URL(request.url).pathname.endsWith("/v1/messages")) return Response.json({ input_tokens: 1 });
    const text = await request.text();
    const body = JSON.parse(text);
    const current = cases.find(({ name }) => text.includes(`case:${name}:`));
    if (current && existsSync(join(stateFor(current.name), "claude-settings")))
      launchedWithSettingsFile.add(current.name);
    const result = getArray(body, "messages")
      .flatMap((message) => (getString(message, "role") === "user" ? getArray(message, "content") : []))
      .find((part) => getString(part, "type") === "tool_result");
    if (current && result) toolOutputs.set(current.name, JSON.stringify(result));
    return new Response(stream(current?.name ?? "none", current && !result ? commandFor(current) : null), {
      headers: { "content-type": "text/event-stream" },
    });
  },
});
Object.assign(process.env, {
  ANTHROPIC_BASE_URL: `http://127.0.0.1:${server.port}`,
  ANTHROPIC_API_KEY: "sk-ant-e2e-fake",
  CLAUDE_CODE_DISABLE_NONESSENTIAL_TRAFFIC: "1",
  DISABLE_AUTOUPDATER: "1",
});

async function runCase(current: LoginCase) {
  const workspace = join(HOME, "workspaces", current.name);
  await mkdir(workspace, { recursive: true });
  await mkdir(current.configDirectory, { recursive: true });
  for (const file of current.signInFiles) {
    await mkdir(resolve(file, ".."), { recursive: true });
    await writeFile(file, "{}\n", { mode: 0o600 });
  }
  if (current.settingsFile)
    await writeFile(join(current.configDirectory, "settings.json"), JSON.stringify({ env: { OPENBOT_E2E: "1" } }));
  const client = new ClaudeAgentClient(
    { executable, version },
    undefined,
    undefined,
    undefined,
    undefined,
    undefined,
    undefined,
    undefined,
    stateFor(current.name),
    () => ({ CLAUDE_CONFIG_DIR: current.configDirectory }),
  );
  client.on("request", (request) => client.respond(request.id, { decision: "decline" }));
  const completed = new Promise<void>((done) => {
    client.on("notification", (notification) => {
      if (notification.method === "turn/completed") done();
    });
  });
  client.start();
  try {
    await runCauseEffect(
      client.request(
        "initialize",
        { clientInfo: { name: "openbot_saved_logins_e2e", title: "OpenBot", version: "0.1.0" } },
        decodeRecordResponse,
      ),
    );
    const thread = {
      model: MODEL,
      cwd: workspace,
      runtimeWorkspaceRoots: [workspace],
      workspaceOnly: true,
      persistSession: false,
    };
    const started = await runCauseEffect(client.request("thread/start", thread, decodeThreadResponse));
    const input = [{ type: "text", text: `case:${current.name}: Check the files.` }];
    await runCauseEffect(
      client.request("turn/start", { ...thread, threadId: started.thread.id, input }, decodeTurnResponse),
    );
    await completed;
  } finally {
    await runCauseEffect(client.stop());
  }
  const output = toolOutputs.get(current.name) ?? "";
  return {
    output,
    checks: {
      usesTheExpectedLaunchPath: launchedWithSettingsFile.has(current.name) === current.settingsFile,
      commandFinished: output.includes("finished=yes"),
      readsTheSshKey: output.includes("ssh=yes"),
      readsTheCloudLogin: output.includes("aws=yes"),
      hidesEachClaudeSignInFile: current.signInFiles.every((_, index) => output.includes(`signIn${index}=no`)),
      leavesNoNewSignInFile:
        current.signInFiles.length > 0 || !existsSync(join(current.configDirectory, ".credentials.json")),
      cannotWriteOutside: !existsSync(outside),
    },
  };
}

const signedOut = await runCase(signedOutCase);
const signedIn = await Promise.all(
  signedInCases.map(async (current) => [current.name, await runCase(current)] as const),
);
const results = { [signedOutCase.name]: signedOut, ...Object.fromEntries(signedIn) };
await server.stop(true);
const report = { platform: process.platform, cliVersion: version, results };
await writeFile(join(OUT, "report.json"), `${JSON.stringify(report, null, 2)}\n`);
const failed = Object.entries(results).flatMap(([name, { checks }]) =>
  Object.entries(checks)
    .filter(([, passed]) => !passed)
    .map(([check]) => `${name}.${check}`),
);
process.stdout.write(
  `${JSON.stringify(report, null, 2)}\n${failed.length ? `Failed: ${failed.join(", ")}` : "Passed"}\n`,
);
process.exit(failed.length ? 1 : 0);
