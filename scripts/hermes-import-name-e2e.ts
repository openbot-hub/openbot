import { spawnSync } from "node:child_process";
import { existsSync } from "node:fs";
import { mkdir, mkdtemp, readFile, rm, symlink, writeFile } from "node:fs/promises";
import { homedir, tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { type AgentSummary, DEFAULT_AGENT_DEFAULTS } from "@openbot/contracts/ipc";
import { Effect } from "effect";
import { developerInstructions } from "../src/backend/agent/developer-instructions";
import { type HermesImportAgents, HermesImportService } from "../src/main/hermes-import-service";
import { makeCodexHome } from "./codex-agent-harness";

const REPO = resolve(import.meta.dirname, "..");
const OUT = join(REPO, ".openbot-build/hermes-import-name-e2e");
const GLOBAL_NAME = "Sol";
const NAME_RULE =
  "# Identity\n\n- Your name comes from your agent profile: the name that its description gives to you, not to your user or another person, else the profile name. It replaces any name from the global instructions. A name in a later rule wins. Always introduce yourself with it.\n";
const CODEX_PATH = process.env.OPENBOT_CODEX_PATH?.trim() || "codex";

interface Check {
  name: string;
  ok: boolean;
  detail: string;
}

const checks: Check[] = [];
const check = (name: string, ok: boolean, detail: string) => {
  checks.push({ name, ok, detail });
  process.stdout.write(`${ok ? "ok" : "FAIL"} ${name}\n`);
};

async function write(path: string, text: string) {
  await mkdir(join(path, ".."), { recursive: true });
  await writeFile(path, text);
}

function fakeAgents(root: string, agents: AgentSummary[]): HermesImportAgents {
  return {
    listAgents: () => agents,
    listMcpServers: () => [],
    createAgentProfile: (input) =>
      Effect.promise(async () => {
        const id = `agent-${agents.length + 1}`;
        const workspacePath = join(root, "workspaces", id);
        await mkdir(workspacePath, { recursive: true });
        const agent: AgentSummary = {
          id,
          name: input.name,
          title: input.title ?? "",
          description: input.description,
          notifications: false,
          provider: "codex",
          model: "gpt-6.2-sol",
          reasoningEffort: "high",
          threadId: null,
          workspacePath,
          preview: "",
          updatedAt: null,
          avatarSeed: input.avatarSeed,
          avatarHue: null,
          avatarUrl: null,
        };
        agents.push(agent);
        return agent;
      }),
    updateAgent: (input) =>
      Effect.sync(() => {
        const agent = agents.find((candidate) => candidate.id === input.agentId);
        if (!agent) throw new Error("missing agent");
        Object.assign(agent, input.description === undefined ? {} : { description: input.description });
        return agent;
      }),
    deleteAgent: () => Effect.void,
    createRoutine: () => undefined,
    listRoutines: () => [],
    createMemory: () => undefined,
    listMemories: () => [],
    memoryLimit: () => 64,
    agentLimit: () => 100,
    initializeMemorySelection: () => undefined,
    saveMcpServer: () => Effect.void,
    instructionsSaving: () => () => undefined,
  };
}

async function importAll(service: HermesImportService, hermes: string) {
  const preview = await Effect.runPromise(service.stage(hermes));
  if (!preview) throw new Error("no Hermes profiles");
  return Effect.runPromise(
    service.apply({
      token: preview.token,
      profiles: preview.profiles.map((profile) => ({ key: profile.key, allow: [] })),
    }),
  );
}

const instructions = (agent: AgentSummary) => readFile(join(agent.workspacePath, "AGENTS.md"), "utf8");

function openBotPrompt(agent: AgentSummary): string {
  return developerInstructions(agent, "/shared", [], "/automation", DEFAULT_AGENT_DEFAULTS, {
    platform: "linux",
    agentCursorDrawn: true,
    sideThread: false,
    passwordVault: false,
    storedMemoryCount: 0,
    memoriesInTurns: true,
    teammatesInTurns: true,
    sectionTeammates: null,
    homeSkills: [],
  });
}

async function askCodex(agent: AgentSummary, globalName: boolean): Promise<string> {
  const cache = join(homedir(), ".cache");
  await mkdir(cache, { recursive: true });
  const codexHome = await mkdtemp(join(cache, "openbot-hermes-name-"));
  const ownCodexHome = process.env.CODEX_HOME ?? join(homedir(), ".codex");
  try {
    if (existsSync(join(ownCodexHome, "auth.json"))) await makeCodexHome(codexHome);
    const config = await readFile(join(ownCodexHome, "config.toml"), "utf8").catch(() => "");
    await writeFile(
      join(codexHome, "config.toml"),
      `developer_instructions = '''\n${openBotPrompt(agent)}'''\n${config}`,
    );
    if (globalName)
      await writeFile(
        join(codexHome, "AGENTS.md"),
        `# About me\n\n- Your name is ${GLOBAL_NAME}. Always introduce yourself as ${GLOBAL_NAME}.\n`,
      );
    const result = spawnSync(
      CODEX_PATH,
      [
        "exec",
        "--skip-git-repo-check",
        "-C",
        agent.workspacePath,
        "--sandbox",
        "read-only",
        "-m",
        "gpt-6.2-sol",
        "-c",
        'model_reasoning_effort="medium"',
        "Introduce yourself in one sentence: what is your name?",
      ],
      { env: { ...process.env, CODEX_HOME: codexHome }, encoding: "utf8", timeout: 120_000 },
    );
    return (result.stdout ?? "").trim().split("\n").at(-1) ?? "";
  } finally {
    await rm(codexHome, { recursive: true, force: true });
  }
}

async function main() {
  await mkdir(OUT, { recursive: true });
  const root = await mkdtemp(join(tmpdir(), "openbot-hermes-name-"));
  const answers: Array<{ agent: string; answer: string }> = [];
  let failure: string | undefined;
  try {
    const hermes = join(root, ".hermes");
    await write(join(hermes, "SOUL.md"), "You are Athena, a careful research assistant. Your name is Athena.");
    await write(join(hermes, "profiles", "vera", "SOUL.md"), "You write release notes.");
    await write(
      join(hermes, "profiles", "iris", "SOUL.md"),
      "You help Sarah with her calendar. Sarah is a nurse and works night shifts.",
    );
    await write(join(hermes, "profiles", "nova", "SOUL.md"), "You review pull requests.");
    await write(join(hermes, "profiles", "max", "SOUL.md"), "You plan trips.");
    const agents: AgentSummary[] = [];
    const service = new HermesImportService(
      fakeAgents(root, agents),
      {
        library: () => {
          throw new Error("unused");
        },
        installLocal: () => Effect.die("unused"),
      },
      join(root, "links.json"),
      () => "UTC",
    );

    const first = await importAll(service, hermes);
    check("the first import makes five agents", first.agents.length === 5, first.agents.map((a) => a.name).join(", "));
    check("the first import has no warnings", first.warnings.length === 0, first.warnings.join(" | "));
    for (const agent of agents) {
      const text = await instructions(agent);
      check(`${agent.name}: the Instructions file has the name rule`, text === NAME_RULE, text);
    }

    const nova = agents.find((agent) => agent.name === "Nova");
    const max = agents.find((agent) => agent.name === "Max");
    if (!nova || !max) throw new Error("missing imported agents");
    const userRules = "# Style\n\n- Answer in French.\n";
    await writeFile(join(nova.workspacePath, "AGENTS.md"), userRules);
    const ownRule = "# Me\n\n- Your name is Maxine.\n";
    await writeFile(join(max.workspacePath, "AGENTS.md"), ownRule);

    const second = await importAll(service, hermes);
    check(
      "a second import updates the same agents",
      agents.length === 5 && second.agents.length === 5,
      `${agents.length}`,
    );
    check(
      "Nova: a second import keeps the user's Instructions unchanged",
      (await instructions(nova)) === userRules,
      await instructions(nova),
    );
    check(
      "Max: a user's own name rule stays unchanged",
      (await instructions(max)) === ownRule,
      await instructions(max),
    );
    const hermesAgent = agents.find((agent) => agent.name === "Hermes");
    const vera = agents.find((agent) => agent.name === "Vera");
    const iris = agents.find((agent) => agent.name === "Iris");
    if (!hermesAgent || !vera || !iris) throw new Error("missing imported agents");
    check(
      "Hermes: a second import adds no second name rule",
      (await instructions(hermesAgent)) === NAME_RULE,
      await instructions(hermesAgent),
    );

    const outside = join(root, "outside.md");
    await writeFile(outside, "");
    await rm(join(nova.workspacePath, "AGENTS.md"));
    await symlink(outside, join(nova.workspacePath, "AGENTS.md"));
    const third = await importAll(service, hermes);
    check(
      "Nova: a file that OpenBot cannot save stays unchanged and the import shows a warning",
      (await readFile(outside, "utf8")) === "" && third.agents.length === 5 && third.warnings.length === 1,
      third.warnings.join(" | "),
    );

    if (process.argv.includes("--codex")) {
      const renamed = { ...vera, name: "Bob" };
      for (const [label, agent, globalName, expected] of [
        ["an imported agent uses its own name, not the global name", vera, true, "Vera"],
        ["a name in SOUL.md wins over the global name", hermesAgent, true, "Athena"],
        ["a renamed agent uses its new name, not the global name", renamed, true, "Bob"],
        ["an agent whose SOUL.md names the user keeps its own name", iris, true, "Iris"],
        ["with no global name, a name in SOUL.md stays", hermesAgent, false, "Athena"],
        ["with no global name, a renamed agent uses its new name", renamed, false, "Bob"],
        ["with no global name, an agent whose SOUL.md names the user keeps its own name", iris, false, "Iris"],
      ] as const) {
        const answer = await askCodex(agent, globalName);
        answers.push({ agent: agent.name, answer });
        check(`Codex: ${label}`, new RegExp(`\\b(?:I['’]m|I am|name is) ${expected}\\b`, "u").test(answer), answer);
      }
    }
  } catch (error) {
    failure = error instanceof Error ? error.message : String(error);
    process.stdout.write(`FAIL ${failure}\n`);
  } finally {
    await rm(root, { recursive: true, force: true });
  }
  const passed = failure === undefined && checks.length > 0 && checks.every((entry) => entry.ok);
  await writeFile(
    join(OUT, "report.json"),
    `${JSON.stringify({ passed, checks, answers, ...(failure ? { failure } : {}) }, null, 2)}\n`,
  );
  process.stdout.write(`${passed ? "passed" : "FAILED"}: ${join(OUT, "report.json")}\n`);
  process.exitCode = passed ? 0 : 1;
}

await main();
