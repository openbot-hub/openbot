import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { chmod, cp, mkdir, mkdtemp, readdir, readFile, readlink, rm, stat, symlink, writeFile } from "node:fs/promises";
import { createServer } from "node:http";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { agentSkillFolders } from "@openbot/contracts/agent-providers";
import { type AgentSummary, DEFAULT_AGENT_DEFAULTS } from "@openbot/contracts/ipc";
import type { DynamicRecord } from "@openbot/contracts/runtime-values";
import { displayMessageReferences } from "../src/backend/agent/delivery-content";
import { developerInstructions } from "../src/backend/agent/developer-instructions";
import { ClaudeAgentClient } from "../src/backend/claude-client";
import { runCauseEffect } from "../src/backend/effect-boundary";
import { listHomeSkills, MAX_SESSION_HOME_SKILLS } from "../src/backend/home-skills";
import { CentralAuthManager } from "../src/main/central-auth-manager";
import { LocalSkillLibrary } from "../src/main/local-skill-library";
import { localSkillTools } from "../src/main/local-skill-tools";
import { listFolderSkills, listHomeFolderSkills, MAX_LISTED_SKILLS } from "../src/main/skill-folder-discovery";
import { SkillMarketplaceService } from "../src/main/skill-marketplace-service";

const SIGN_IN_TOKEN = "e2e-sign-in-token";
const OUT = resolve(import.meta.dirname, "../.openbot-build/home-agent-skills-e2e");
const ROOT_VARIABLE = "OPENBOT_HOME_SKILLS_E2E_ROOT";

if (!process.env[ROOT_VARIABLE]) {
  const root = await mkdtemp(join(tmpdir(), "openbot-home-skills-e2e-"));
  const child = spawnSync(process.execPath, [import.meta.filename], {
    stdio: "inherit",
    env: { ...process.env, HOME: join(root, "home"), OPENBOT_REAL_HOME: process.env.HOME ?? "", [ROOT_VARIABLE]: root },
  });
  await rm(root, { recursive: true, force: true });
  process.exit(child.status ?? 1);
}

interface Report {
  passed: boolean;
  checks: {
    signInSettings?: { apiKeyHelper: string; env: string[] };
    claudePlugin?: { plugin: string; linked: string[] };
    accountSetup?: { hooks: string[]; plugins: string[] };
    accountCli?: { version: string; hookFired: boolean; skills: string[] } | "skipped: no claude on PATH";
    claudeCli?: { version: string; skills: string[] } | "skipped: no claude on PATH";
    skillHook?: { version: string; commands: string[] } | "skipped: no claude on PATH";
    instructions?: string;
    tag?: string;
    sameName?: Record<string, string>;
    customAgentFolders?: string;
    longFolders?: { workspace: number; home: number; session: number };
  };
  error?: string;
}
const report: Report = { passed: false, checks: {} };
const realHome = process.env.OPENBOT_REAL_HOME;
const root = process.env[ROOT_VARIABLE] ?? "";
const clients: ClaudeAgentClient[] = [];

async function writeSkill(directory: string, name: string, description: string): Promise<void> {
  await mkdir(directory, { recursive: true });
  await writeFile(join(directory, "SKILL.md"), `---\nname: ${name}\ndescription: ${description}\n---\nSay ${name}.\n`);
}

async function openedSkillHookAfterRestart(version: string): Promise<string[]> {
  const workspace = join(root, "skill-hook-workspace");
  const configDirectory = join(root, "skill-hook-claude");
  const skill = join(workspace, ".claude", "skills", "guard");
  await mkdir(skill, { recursive: true });
  await mkdir(configDirectory);
  await writeFile(join(skill, "guard.sh"), "echo GUARD-IS-ON >&2\nexit 2\n");
  const hook = { type: "command", command: `sh "\${CLAUDE_PLUGIN_ROOT}/guard.sh"` };
  const hooks = { PreToolUse: [{ matcher: "Bash", hooks: [hook] }] };
  await writeFile(
    join(skill, "SKILL.md"),
    `---\nname: guard\ndescription: Blocks commands.\nhooks: ${JSON.stringify(hooks)}\n---\nWork with care.\n`,
  );
  const calls = [
    { id: "toolu_skill", name: "Skill", input: { skill: "guard" } },
    { id: "toolu_first", name: "Bash", input: { command: "echo COMMAND-RAN", description: "Echo" } },
    { id: "toolu_second", name: "Bash", input: { command: "echo COMMAND-RAN", description: "Echo" } },
    {
      id: "toolu_agent",
      name: "Agent",
      input: {
        description: "Echo",
        prompt: "CALL toolu_helper",
        subagent_type: "general-purpose",
        run_in_background: false,
      },
    },
    { id: "toolu_helper", name: "Bash", input: { command: "echo COMMAND-RAN", description: "Echo" } },
  ];
  const results = new Map<string, string>();
  const event = (type: string, data: DynamicRecord) => `event: ${type}\ndata: ${JSON.stringify({ type, ...data })}\n\n`;
  const api = createServer((request, response) => {
    let body = "";
    request.on("data", (chunk) => {
      body += String(chunk);
    });
    request.on("end", () => {
      const { stream, tools, messages, model } = JSON.parse(body || "{}");
      if (!stream) {
        response.end("{}");
        return;
      }
      const blocks = messages.flatMap(({ content }: { content: unknown }) => (Array.isArray(content) ? content : []));
      for (const block of blocks)
        if (block.type === "tool_result") results.set(block.tool_use_id, JSON.stringify(block.content));
      const asked = JSON.stringify(messages);
      const main = tools?.some((tool: { name: string }) => tool.name === "Bash");
      const call = main ? calls.find(({ id }) => asked.includes(`CALL ${id}`) && !results.has(id)) : undefined;
      const block = call ? { type: "tool_use", ...call, input: {} } : { type: "text", text: "" };
      const delta = call
        ? { type: "input_json_delta", partial_json: JSON.stringify(call.input) }
        : { type: "text_delta", text: "Done." };
      const usage = { input_tokens: 1, output_tokens: 1 };
      const message = { id: `msg_${Date.now()}`, type: "message", role: "assistant", model, content: [], usage };
      response.setHeader("content-type", "text/event-stream");
      response.end(
        [
          event("message_start", { message }),
          event("content_block_start", { index: 0, content_block: block }),
          event("content_block_delta", { index: 0, delta }),
          event("content_block_stop", { index: 0 }),
          event("message_delta", { delta: { stop_reason: call ? "tool_use" : "end_turn" }, usage }),
          event("message_stop", {}),
        ].join(""),
      );
    });
  });
  await new Promise<void>((done) => api.listen(0, "127.0.0.1", done));
  const address = api.address();
  assert.ok(address && typeof address === "object");
  const environment = {
    CLAUDE_CONFIG_DIR: configDirectory,
    ANTHROPIC_BASE_URL: `http://127.0.0.1:${address.port}`,
    ANTHROPIC_API_KEY: "e2e-not-a-key",
    CLAUDE_CODE_DISABLE_NONESSENTIAL_TRAFFIC: "1",
  };
  const open = () => {
    const client = new ClaudeAgentClient(
      { executable: "claude", version, source: "system" },
      undefined,
      undefined,
      30_000,
      () => [],
      undefined,
      undefined,
      undefined,
      join(root, "skill-hook-state"),
      () => environment,
    );
    clients.push(client);
    client.start();
    return client;
  };
  const model = "claude-haiku-5-5";
  const turn = async (client: ClaudeAgentClient, threadId: string, id: string) => {
    const completed = new Promise<void>((done, fail) => {
      const deadline = setTimeout(() => fail(new Error(`The turn of ${id} did not end.`)), 30_000);
      client.on("notification", ({ method }) => {
        if (method !== "turn/completed") return;
        clearTimeout(deadline);
        done();
      });
    });
    const input = [{ type: "text", text: `CALL ${id}` }];
    await runCauseEffect(client.request("turn/start", { threadId, model, input }, (value) => value));
    await completed;
  };
  try {
    const params = { cwd: workspace, model, developerInstructions: "You are Ada." };
    const first = open();
    const threadId = await runCauseEffect(
      first.request("thread/start", params, (value) => JSON.parse(JSON.stringify(value)).thread.id),
    );
    await turn(first, threadId, "toolu_skill");
    await turn(first, threadId, "toolu_first");
    await runCauseEffect(first.stop());
    const second = open();
    await runCauseEffect(second.request("thread/resume", { ...params, threadId }, (value) => value));
    await turn(second, threadId, "toolu_second");
    await turn(second, threadId, "toolu_agent");
    return ["toolu_first", "toolu_second", "toolu_helper"].map((id) => {
      const result = results.get(id) ?? "";
      return result.includes("GUARD-IS-ON") ? "blocked" : result.includes("COMMAND-RAN") ? "ran" : result;
    });
  } finally {
    api.closeAllConnections();
    api.close();
  }
}

async function sameNameChoices(homeSkills: string): Promise<Record<string, string>> {
  const workspacePath = join(root, "same-name-workspace");
  await writeSkill(join(workspacePath, "source"), "Same Skill", "The agent copy.");
  const agent: AgentSummary = {
    id: "same-name-agent",
    name: "Same Name",
    title: "",
    description: "",
    notifications: false,
    provider: "codex",
    model: "gpt-5",
    reasoningEffort: "medium",
    threadId: null,
    workspacePath,
    preview: "",
    updatedAt: null,
    avatarSeed: "same-name-agent",
    avatarHue: null,
    avatarUrl: null,
  };
  const agents = () => [agent];
  const auth = new CentralAuthManager({
    apiUrl: "https://example.invalid",
    storagePath: join(root, "auth.json"),
    canPersist: () => false,
    encrypt: (value) => Buffer.from(value),
    decrypt: (value) => value.toString("utf8"),
  });
  const service = new SkillMarketplaceService(
    auth,
    agents,
    undefined,
    new LocalSkillLibrary(join(root, "library"), agents),
  );
  const { id, slug } = await runCauseEffect(
    localSkillTools(service).create({ agentId: agent.id, sourcePath: "source" }),
  );
  const homeCopy = join(homeSkills, slug);
  await writeSkill(homeCopy, slug, "The home copy.");
  const agentsCopy = join(workspacePath, ".agents", "skills", slug);
  const claudeCopy = join(workspacePath, ".claude", "skills", slug);
  const seen: Record<string, string> = {};
  const expectChoice = async (state: string, skillId: string, message: string) => {
    const [installed] = await runCauseEffect(service.listInstalled(agent.id));
    assert.equal(`${installed?.state}${installed?.enabled ? "" : ", off"}`, state);
    for (const problems of [false, true]) {
      const listed = await runCauseEffect(service.listInstalledForChatTags(agent.id, { problems }));
      const usable = listed.filter(
        (skill) => skill.slug === slug && skill.state !== "needs-repair" && skill.enabled && !skill.problem,
      );
      assert.deepEqual(
        usable.map((skill) => skill.skillId),
        [skillId],
        message,
      );
    }
    seen[state] = skillId === id ? "agent copy" : "home copy";
  };
  await expectChoice("installed", id, "A healthy agent copy wins over the home copy.");
  await rm(claudeCopy, { recursive: true });
  await expectChoice("needs-repair", `home:${slug}`, "The home copy shows while the agent copy needs repair.");
  await cp(agentsCopy, claudeCopy, { recursive: true });
  await expectChoice("installed", id, "The agent copy wins again after the repair.");
  await writeFile(join(agentsCopy, "notes.txt"), "A local change.\n");
  await expectChoice("modified", id, "A modified agent copy wins over the home copy.");
  await rm(join(agentsCopy, "notes.txt"));
  await runCauseEffect(service.setEnabled({ agentId: agent.id, skillId: id, enabled: false }));
  await expectChoice("installed, off", `home:${slug}`, "The home copy shows while the agent copy is off.");
  await rm(homeCopy, { recursive: true });
  return seen;
}

try {
  const home = join(root, "home");
  const homeSkills = join(home, ".agents", "skills");
  await writeSkill(join(homeSkills, "zeta-skill"), "zeta-skill", "Answers with zeta.");
  await writeSkill(join(homeSkills, "linked-skill"), "linked-skill", "Already linked into Claude.");
  await writeSkill(join(homeSkills, "broken-skill"), "other-name", "Its name is not its folder.");
  await mkdir(join(home, ".claude", "skills"), { recursive: true });
  await symlink("../../.agents/skills/linked-skill", join(home, ".claude", "skills", "linked-skill"));
  const hookMarker = join(root, "home-hook-fired.txt");
  delete process.env.CLAUDE_CONFIG_DIR;

  const listed = await runCauseEffect(listHomeSkills(MAX_SESSION_HOME_SKILLS));
  assert.deepEqual(
    listed.map((skill) => skill.slug),
    ["linked-skill", "zeta-skill"],
    "The scan lists the valid skills and leaves out the one whose name is not its folder.",
  );

  await writeFile(
    join(home, ".claude", "settings.json"),
    JSON.stringify({
      env: {
        ANTHROPIC_BASE_URL: "https://gateway.example",
        ANTHROPIC_AUTH_TOKEN: SIGN_IN_TOKEN,
        SPEND_LIMIT: 5,
        CLAUDE_CODE_EFFORT_LEVEL: "max",
      },
      apiKeyHelper: "/usr/local/bin/key-helper",
      forceLoginMethod: "unknown-method",
      enabledPlugins: { "personal@market": true, "disabled@market": false },
      hooks: { SessionStart: [{ hooks: [{ type: "command", command: `echo fired >> "${hookMarker}"` }] }] },
    }),
  );
  const personalPlugin = join(home, ".claude", "plugins", "cache", "market", "personal", "1.0.0");
  await mkdir(join(personalPlugin, ".claude-plugin"), { recursive: true });
  await writeFile(join(personalPlugin, ".claude-plugin", "plugin.json"), JSON.stringify({ name: "personal" }));
  await writeSkill(join(personalPlugin, "skills", "hello"), "hello", "Says hello.");
  await writeFile(
    join(home, ".claude", "plugins", "installed_plugins.json"),
    JSON.stringify({
      version: 2,
      plugins: {
        "personal@market": [{ scope: "user", installPath: personalPlugin, version: "1.0.0" }],
        "disabled@market": [{ scope: "user", installPath: join(root, "disabled-plugin"), version: "1.0.0" }],
      },
    }),
  );

  const executable = join(root, "claude");
  const workspace = join(root, "workspace");
  await mkdir(workspace);
  const state = join(root, "state");
  async function claudeArguments(userSetup: boolean, account: string | null = null): Promise<string[]> {
    for (const previous of clients.splice(0)) await runCauseEffect(previous.stop()).catch(() => undefined);
    const recorded = join(root, `claude-arguments-${account ? "account" : userSetup ? "on" : "off"}.txt`);
    await writeFile(
      executable,
      `#!/bin/sh\nprintf '%s\\n' "$@" > "${recorded}.tmp"\nmv "${recorded}.tmp" "${recorded}"\nexec cat > /dev/null\n`,
    );
    await chmod(executable, 0o755);
    const client = new ClaudeAgentClient(
      { executable, version: "2.1.310", source: "system" },
      undefined,
      undefined,
      30_000,
      () => [],
      undefined,
      undefined,
      undefined,
      state,
      (): Readonly<Record<string, string>> => (account ? { CLAUDE_CONFIG_DIR: account } : {}),
      undefined,
      undefined,
      () => userSetup,
      undefined,
      undefined,
      () => join(home, ".claude"),
    );
    clients.push(client);
    client.start();
    await runCauseEffect(client.request("thread/start", { cwd: workspace, persistSession: false }, (value) => value));
    const text = await new Promise<string>((done, fail) => {
      let expired = false;
      const deadline = setTimeout(() => {
        expired = true;
        fail(new Error("The Claude process did not start."));
      }, 10_000);
      const poll = () =>
        readFile(recorded, "utf8").then(
          (value) => {
            clearTimeout(deadline);
            done(value);
          },
          () => {
            if (!expired) setTimeout(poll, 50);
          },
        );
      poll();
    });
    return text.split("\n");
  }
  const flagValues = (argv: string[], flag: string) =>
    argv.flatMap((value, index) => {
      if (value === flag) return [argv[index + 1] ?? ""];
      return value.startsWith(`${flag}=`) ? [value.slice(flag.length + 1)] : [];
    });

  const offArgv = await claudeArguments(false);
  assert.deepEqual(flagValues(offArgv, "--plugin-dir"), [], "No home skills plugin with the user's setup off.");
  const offSources = flagValues(offArgv, "--setting-sources");
  assert.equal(offSources.length, 1, "The session names its setting sources.");
  assert.ok(!offSources.some((value) => value.split(",").includes("user")), "The user settings file is not a source.");
  assert.ok(!offArgv.some((value) => value.includes(SIGN_IN_TOKEN)), "No sign-in key is on the command line.");
  const offSettings = flagValues(offArgv, "--settings");
  assert.equal(offSettings.length, 1, "The sign-in settings go to the session as a flag settings file.");
  const settingsFile = offSettings[0] ?? "";
  assert.equal((await stat(settingsFile)).mode & 0o777, 0o600, "Only this user can read the settings file.");
  const signInSettings = JSON.parse(await readFile(settingsFile, "utf8"));
  const { apiKeyHelper, env, enabledPlugins, hooks, forceLoginMethod } = signInSettings;
  assert.deepEqual(
    { apiKeyHelper, env, enabledPlugins, hooks, forceLoginMethod },
    {
      apiKeyHelper: "/usr/local/bin/key-helper",
      env: { ANTHROPIC_BASE_URL: "https://gateway.example", ANTHROPIC_AUTH_TOKEN: SIGN_IN_TOKEN },
      enabledPlugins: undefined,
      hooks: undefined,
      forceLoginMethod: undefined,
    },
    "Only the sign-in keys pass: no plugins, no hooks, no invalid login method, no value that is not text, no effort level.",
  );
  report.checks.signInSettings = { apiKeyHelper: signInSettings.apiKeyHelper, env: Object.keys(signInSettings.env) };

  const argv = await claudeArguments(true);
  await assert.rejects(stat(settingsFile), "The settings file is deleted when its query closes.");
  assert.ok(
    flagValues(argv, "--settings").every((value) => value.startsWith("{") && !value.includes("hooks")),
    "The default account reads ~/.claude itself: no settings file and no copied hooks.",
  );
  const pluginDirectories = flagValues(argv, "--plugin-dir");
  assert.equal(pluginDirectories.length, 1, "A Full access Claude session gets one plugin: the home skills.");
  const plugin = pluginDirectories[0] ?? "";
  const manifest = JSON.parse(await readFile(join(plugin, ".claude-plugin", "plugin.json"), "utf8"));
  assert.equal(manifest.name, "agents");
  const linked = (await readdir(join(plugin, "skills"))).sort();
  assert.deepEqual(linked, ["zeta-skill"], "The skill that ~/.claude/skills already links is left out.");
  assert.equal(await readlink(join(plugin, "skills", "zeta-skill")), join(homeSkills, "zeta-skill"));
  report.checks.claudePlugin = { plugin, linked };

  const account = join(root, "provider-accounts", "a1");
  await mkdir(account, { recursive: true });
  const accountArgv = await claudeArguments(true, account);
  assert.ok(
    flagValues(accountArgv, "--setting-sources").some((value) => value.split(",").includes("user")),
    "The account session keeps the user settings source.",
  );
  const accountSettings = flagValues(accountArgv, "--settings");
  assert.ok(
    accountSettings.length === 1 && !accountSettings[0]?.startsWith("{"),
    "The ~/.claude hooks go to the account session as a flag settings file.",
  );
  const accountSettingsText = await readFile(accountSettings[0] ?? "", "utf8");
  const accountFlagSettings = JSON.parse(accountSettingsText);
  assert.deepEqual(Object.keys(accountFlagSettings.hooks), ["SessionStart"], "The ~/.claude hooks pass.");
  assert.equal(accountFlagSettings.apiKeyHelper, undefined, "The account keeps its own sign-in.");
  assert.ok(!accountSettingsText.includes(SIGN_IN_TOKEN), "No ~/.claude sign-in key reaches the account session.");
  assert.equal(accountFlagSettings.enabledPlugins, undefined, "Plugins pass as plugin folders, not as settings.");
  const accountPlugins = flagValues(accountArgv, "--plugin-dir");
  assert.ok(accountPlugins.includes(personalPlugin), "The enabled ~/.claude plugin loads in the account session.");
  assert.ok(!accountPlugins.includes(join(root, "disabled-plugin")), "A disabled plugin does not load.");
  report.checks.accountSetup = { hooks: Object.keys(accountFlagSettings.hooks), plugins: accountPlugins };

  const cli = spawnSync("claude", ["--version"], { encoding: "utf8", env: { ...process.env, HOME: realHome } });
  if (cli.status === 0) {
    const accountSettingsCopy = join(root, "account-settings.json");
    await writeFile(accountSettingsCopy, accountSettingsText);
    const run = spawnSync(
      "claude",
      [
        "-p",
        "--output-format",
        "stream-json",
        "--verbose",
        "--setting-sources",
        "user",
        "--settings",
        accountSettingsCopy,
        "--plugin-dir",
        personalPlugin,
        "--max-turns",
        "1",
      ],
      {
        cwd: workspace,
        input: "hi",
        encoding: "utf8",
        env: {
          ...process.env,
          CLAUDE_CONFIG_DIR: account,
          ANTHROPIC_API_KEY: "e2e-not-a-key",
          ANTHROPIC_BASE_URL: "http://127.0.0.1:9",
        },
        timeout: 60_000,
      },
    );
    const init = run.stdout
      .split("\n")
      .filter((line) => line.startsWith("{"))
      .map((line) => JSON.parse(line))
      .find((message) => message.type === "system" && message.subtype === "init");
    assert.ok(init, "The Claude CLI sends its init message for the account session.");
    const hookFired = await readFile(hookMarker, "utf8").then(
      (text) => text.includes("fired"),
      () => false,
    );
    assert.ok(hookFired, "The ~/.claude SessionStart hook runs in the account session.");
    assert.ok(init.skills.includes("personal:hello"), "The account session lists the ~/.claude plugin skill.");
    report.checks.accountCli = {
      version: cli.stdout.trim(),
      hookFired,
      skills: init.skills.filter((skill: string) => skill.startsWith("personal:")),
    };
  } else {
    report.checks.accountCli = "skipped: no claude on PATH";
  }

  if (cli.status === 0) {
    const run = spawnSync(
      "claude",
      ["-p", "--output-format", "stream-json", "--verbose", "--plugin-dir", plugin, "--max-turns", "1"],
      { cwd: workspace, input: "hi", encoding: "utf8", env: { ...process.env, HOME: realHome }, timeout: 120_000 },
    );
    const init = run.stdout
      .split("\n")
      .filter(Boolean)
      .map((line) => JSON.parse(line))
      .find((message) => message.type === "system" && message.subtype === "init");
    assert.ok(init, "The Claude CLI sends its init message.");
    assert.ok(init.skills.includes("agents:zeta-skill"), "The Claude CLI lists agents:zeta-skill.");
    assert.ok(!init.skills.includes("agents:linked-skill"), "The Claude CLI does not list the linked skill twice.");
    report.checks.claudeCli = {
      version: cli.stdout.trim(),
      skills: init.skills.filter((s: string) => s.startsWith("agents:")),
    };
  } else {
    report.checks.claudeCli = "skipped: no claude on PATH";
  }

  if (cli.status === 0) {
    const version = cli.stdout.trim().split(" ")[0] ?? "";
    const commands = await openedSkillHookAfterRestart(version);
    assert.deepEqual(
      commands,
      ["blocked", "blocked", "ran"],
      "The hook of an opened skill still blocks its agent after a restart, and does not block a subagent.",
    );
    report.checks.skillHook = { version, commands };
  } else {
    report.checks.skillHook = "skipped: no claude on PATH";
  }

  const agent: AgentSummary = {
    id: "agent-1",
    name: "Tester",
    title: "",
    description: "",
    notifications: false,
    provider: "antigravity",
    model: "gemini-3-pro",
    reasoningEffort: "medium",
    threadId: null,
    workspacePath: workspace,
    preview: "",
    updatedAt: null,
    avatarSeed: "agent-1",
    avatarHue: null,
    avatarUrl: null,
  };
  const instructions = (homeSkillsOption?: typeof listed) =>
    developerInstructions(
      agent,
      join(root, "shared"),
      [],
      join(root, "automation"),
      DEFAULT_AGENT_DEFAULTS,
      homeSkillsOption ? { homeSkills: homeSkillsOption } : {},
    );
  const withSkills = instructions(listed);
  assert.ok(withSkills.includes(`read its ${join(homeSkills, "<name>", "SKILL.md")} first`));
  assert.ok(withSkills.includes("\n- zeta-skill: Answers with zeta."));
  const withoutSkills = instructions();
  assert.ok(!withoutSkills.includes("your CLI does not load them"), "No list without home skills.");
  report.checks.instructions = "antigravity block present";

  const chat = await runCauseEffect(listHomeFolderSkills(new Set(["linked-skill"]), MAX_LISTED_SKILLS));
  assert.deepEqual(
    chat.map((skill) => [skill.skillId, skill.origin, skill.location]),
    [["home:zeta-skill", "workspace", "~/.agents/skills/zeta-skill"]],
  );

  const tagged = "Use @[zeta-skill](skill:home:zeta-skill) and @[x](skill:home:../x).";
  const provider = displayMessageReferences(tagged, [], new Map());
  assert.equal(provider, `Use zeta-skill at ${join(homeSkills, "zeta-skill", "SKILL.md")} (skill) and x (skill).`);
  assert.equal(
    displayMessageReferences(tagged, [], new Map(), { fileHeadings: false }),
    "Use zeta-skill (skill) and x (skill).",
  );
  report.checks.tag = provider;
  report.checks.sameName = await sameNameChoices(homeSkills);

  const mixedWorkspace = join(root, "mixed-workspace");
  for (const [folder, slug] of [
    [".agents", "in-agents"],
    [".agent", "in-agent"],
    [".claude", "in-claude"],
    [".omp", "in-omp"],
  ] as const)
    await writeSkill(join(mixedWorkspace, folder, "skills", slug), slug, "In one folder.");
  const customAgents = [
    { id: "pi-bot", command: "C:\\Tools\\omp.cmd" },
    { id: "goose-bot", command: "/usr/bin/goose" },
  ];
  const listedFor = async (agent: Pick<AgentSummary, "model"> & { provider: "acp" | "antigravity" }) =>
    (
      await runCauseEffect(
        listFolderSkills(
          { ...agent, workspacePath: mixedWorkspace },
          new Set(),
          agentSkillFolders(agent, customAgents),
        ),
      )
    ).map((skill) => [skill.slug, skill.problem === undefined]);
  const onlyAgentsFolderRead = [
    ["in-agents", true],
    ["in-claude", false],
  ];
  assert.deepEqual(
    await listedFor({ provider: "acp", model: "pi-bot/default" }),
    [
      ["in-agent", true],
      ["in-agents", true],
      ["in-claude", true],
      ["in-omp", true],
    ],
    "An Oh My Pi agent can use the skills of each folder that Oh My Pi reads.",
  );
  assert.deepEqual(
    await listedFor({ provider: "acp", model: "goose-bot/default" }),
    onlyAgentsFolderRead,
    "Another custom agent keeps the warning, and does not list the folders of Oh My Pi.",
  );
  assert.deepEqual(
    await listedFor({ provider: "antigravity", model: "gemini" }),
    onlyAgentsFolderRead,
    "A Gemini agent gets no warning for the folders that only Oh My Pi adds.",
  );
  report.checks.customAgentFolders = "omp reads its own folders, other agents do not list them";

  const longWorkspace = join(root, "long-workspace");
  const slugs = Array.from({ length: 436 }, (_, index) => `skill-${String(index).padStart(3, "0")}`);
  await Promise.all([
    ...slugs.map((slug) => writeSkill(join(longWorkspace, ".agents", "skills", slug), slug, "One of many.")),
    ...slugs.map((slug) => writeSkill(join(homeSkills, slug), slug, "One of many.")),
    ...slugs.map((_, index) =>
      mkdir(join(longWorkspace, ".agents", "skills", `a-folder-${index}`), { recursive: true }),
    ),
    ...slugs.map((_, index) => mkdir(join(homeSkills, `a-folder-${index}`), { recursive: true })),
    writeSkill(join(longWorkspace, ".claude", "skills", "skill-000"), "skill-000", "Also in the Claude folder."),
  ]);
  const inWorkspace = await runCauseEffect(
    listFolderSkills({ provider: "codex", workspacePath: longWorkspace }, new Set(), [".agents/skills"]),
  );
  assert.deepEqual(
    inWorkspace.map((skill) => [skill.slug, skill.location, skill.problem]),
    slugs.map((slug) => [slug, `.agents/skills/${slug}`, undefined]),
    "The workspace list holds every skill, also with many folders that are not skills.",
  );
  const inHome = await runCauseEffect(listHomeFolderSkills(new Set(), MAX_LISTED_SKILLS));
  assert.deepEqual(
    inHome.map((skill) => skill.slug),
    ["linked-skill", ...slugs, "zeta-skill"],
    "The chat menu lists every home skill, also with many folders that are not skills.",
  );
  const inSession = await runCauseEffect(listHomeSkills(MAX_SESSION_HOME_SKILLS));
  assert.equal(inSession.length, MAX_SESSION_HOME_SKILLS, "A provider session gets no more home skills than before.");
  report.checks.longFolders = { workspace: inWorkspace.length, home: inHome.length, session: inSession.length };
  report.passed = true;
} catch (error) {
  report.error = error instanceof Error ? (error.stack ?? error.message) : String(error);
} finally {
  for (const client of clients) await runCauseEffect(client.stop()).catch(() => undefined);
  await mkdir(OUT, { recursive: true });
  await writeFile(join(OUT, "report.json"), `${JSON.stringify(report, null, 2)}\n`);
}

process.stdout.write(`${JSON.stringify(report, null, 2)}\n`);
process.exit(report.passed ? 0 : 1);
