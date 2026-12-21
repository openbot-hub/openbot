import assert from "node:assert/strict";
import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { sourceText } from "@openbot/i18n/source";
import { AcpAgentClient } from "../src/backend/acp-client";
import { type AcpFlavor, customAgentFlavor, HERMES_ACP_FLAVOR } from "../src/backend/acp-flavor";
import { isMissingProviderSessionError } from "../src/backend/agent/thread-items";
import type { AgentClient } from "../src/backend/agent-client";
import { runCauseEffect } from "../src/backend/effect-boundary";
import { getString } from "../src/backend/protocol";
import { requireProviderDriver } from "../src/backend/provider-drivers";
import { CustomAgentStore } from "../src/main/custom-agent-store";
import { installFakeAgent, readJsonl, runTurn, startThread, stopClients, xorCipher } from "./provider-fakes/host";

const OUT = resolve(import.meta.dirname, "../.openbot-build/acp-flavor-e2e");

const COMMANDS = ["omp", "other-agent"] as const;
type Command = (typeof COMMANDS)[number];
const CUSTOM_AGENT_ONLY: Readonly<Record<Command, boolean>> = { omp: false, "other-agent": true };
const LOAD_ERRORS = [
  ["unsupported", true],
  ["unsupported-other", false],
  ["not-found", true],
  ["session-not-found", true],
  ["session-not-found-other", false],
  ["internal", false],
  ["damaged-store", true],
  ["unreadable-store", true],
  ["other-31002", false],
  ["invalid-id", CUSTOM_AGENT_ONLY],
  ["invalid-id-other", false],
  ["unknown-id", CUSTOM_AGENT_ONLY],
  ["unknown-id-other", false],
] as const;
type LoadError = (typeof LOAD_ERRORS)[number][0];

const BUDGET_NOTICE =
  "No response was returned because static system messages and tool definitions exceed this model's context budget.";
const CHECK_NOTICE =
  "That content did not pass our automated check. Try asking again - a small rephrase usually helps.";
const NO_WORK_FLAVORS = ["hermes", "copilot", "other-agent"] as const;
const RESENT_NOTICE = "BUDGET_RESENT";
const NO_WORK_CASES = [
  ["BUDGET", "context_too_long", BUDGET_NOTICE],
  ["CHECK", "content_blocked", CHECK_NOTICE],
  ["CHECK_USAGE", "content_blocked", CHECK_NOTICE],
  ["BUDGET_QUOTED", null, null],
  ["TEXT_ONLY", null, null],
] as const;

interface CaseResult {
  command: (typeof COMMANDS)[number];
  loadError: LoadError;
  loaded: boolean;
  missingSession: boolean;
}

const HERMES_FLAVORS: readonly { name: string; provider: "hermes" | "acp"; flavor: AcpFlavor }[] = [
  { name: "built-in", provider: "hermes", flavor: HERMES_ACP_FLAVOR },
  { name: "custom", provider: "acp", flavor: customAgentFlavor("hermes") },
];
const HERMES_LABEL = "Hermes";
const NO_ANSWER = sourceText("error.provider.acpNoAnswer", { provider: HERMES_LABEL });
const PARTIAL_WITH_NOTICE =
  "The release notes\n\n⚠️ No reply: scripted didn't produce a reply this time, even after retries. Send `continue` to try again, or switch models with /model.";
const HERMES_TURNS = [
  { prompt: "NOTICE", answerOptional: false, status: "failed", reply: "", error: NO_ANSWER },
  { prompt: "GERMAN", answerOptional: false, status: "failed", reply: "", error: NO_ANSWER },
  { prompt: "PREFIXLESS", answerOptional: false, status: "failed", reply: "", error: NO_ANSWER },
  { prompt: "TOOL NOTICE", answerOptional: false, status: "failed", reply: "", error: NO_ANSWER },
  { prompt: "TOOL NOTICE", answerOptional: true, status: "completed", reply: "", error: null },
  { prompt: "TOOL ANSWER", answerOptional: false, status: "completed", reply: "Done.", error: null },
  { prompt: "PARTIAL", answerOptional: false, status: "completed", reply: PARTIAL_WITH_NOTICE, error: null },
] as const;

const HERMES_FAILURES = [
  ["context_overflow", "context_too_long"],
  ["model_not_found", "model_not_found"],
  ["model_entitlement", "permission"],
  ["content_policy_blocked", "content_blocked"],
  ["guardrail_blocked", "content_blocked"],
  ["data_policy_denied", "permission"],
  ["ssl_cert_verification", "network"],
  ["image_too_large", "attachment_too_large"],
  ["image_corrupt", "attachment_type_unsupported"],
  ["format_error", "invalid_request"],
  ["rate_limit", "rate_limit"],
  ["upstream_rate_limit", "rate_limit"],
  ["billing", "billing"],
  ["auth", "authentication"],
  ["server_error", "provider_unavailable"],
  ["timeout", "timeout"],
  ["incomplete_response", "empty_answer"],
  ["truncated", "turn_limit"],
  ["THROTTLED", "rate_limit"],
  ["TIMED", "timeout"],
  ["FILTERED", "content_blocked"],
  ["LARGE", "context_too_long"],
  ["PARTIAL_FAILURE", "provider_unavailable"],
  ["PLAN", "usage_limit"],
  ["SECRET", "permission"],
  ["PRIOR", "provider_internal_error"],
  ["__proto__", "provider_internal_error"],
  ["unknown", "provider_internal_error"],
] as const;

const HERMES_REPLY_CASES = [
  ["DENIED", "permission"],
  ["LIMIT", "rate_limit"],
  ["BILLING", "billing"],
  ["BUSY", "provider_unavailable"],
  ["QUOTED", null],
  ["FOLLOWUP", null],
  ["WITH_USAGE", null],
  ["OTHER", null],
] as const;

interface HermesCase {
  flavor: string;
  prompt: string;
  answerOptional: boolean;
  status: string | null;
  reply: string;
  error: string | null;
}

interface Report {
  passed: boolean;
  cases: CaseResult[];
  hermesEmptyReply: HermesCase[];
  hermesFailures: { flavor: string; reason: string; cause: string | null }[];
  noWorkNotices: { flavor: string; reply: string; status: string | null; cause: string | null; error: string | null }[];
}

const root = await mkdtemp(join(tmpdir(), "openbot-acp-flavor-e2e-"));
const report: Report = { passed: false, cases: [], hermesEmptyReply: [], hermesFailures: [], noWorkNotices: [] };
const clients: AgentClient[] = [];

try {
  const workspace = join(root, "workspace");
  await mkdir(workspace);
  const stores: CustomAgentStore[] = [];
  const agents: {
    id: string;
    command: (typeof COMMANDS)[number];
    loadError: LoadError;
    missingSession: boolean;
    log: string;
  }[] = [];
  for (const command of COMMANDS) {
    const executable = join(root, "bin", command);
    await installFakeAgent(executable, "session-errors");
    const store = new CustomAgentStore({ path: join(root, `${command}-agents.json`), cipher: xorCipher });
    await runCauseEffect(store.load());
    stores.push(store);
    for (const [loadError, expected] of LOAD_ERRORS) {
      const agent = {
        id: `${command}-${loadError}`,
        command,
        loadError,
        missingSession: typeof expected === "boolean" ? expected : expected[command],
        log: join(root, `${command}-${loadError}.jsonl`),
      };
      agents.push(agent);
      await runCauseEffect(
        store.save({
          id: agent.id,
          name: agent.id,
          command: executable,
          args: ["acp"],
          env: [
            { name: "FAKE_LOAD_ERROR", value: loadError },
            { name: "FAKE_LOG", value: agent.log },
          ],
          usagePrompt: null,
        }),
      );
    }
  }

  const driver = requireProviderDriver("acp");
  const context = {
    apiKey: () => null,
    customProviders: () => [],
    mcpServers: () => [],
    customAgents: () => stores.flatMap((store) => store.configs()),
  };
  const cli = await runCauseEffect(driver.resolveCli());
  const open = () => {
    const client = driver.createClient(cli, 20_000, context, undefined);
    clients.push(client);
    client.start();
    return client;
  };

  let client = open();
  const threads = new Map<string, string>();
  for (const agent of agents) {
    threads.set(agent.id, await startThread(client, { model: `${agent.id}/default`, cwd: workspace }));
  }
  await runCauseEffect(client.stop());
  client = open();
  for (const agent of agents) {
    const threadId = threads.get(agent.id);
    const resumed = await runCauseEffect(
      client.request("thread/resume", { threadId, model: `${agent.id}/default`, cwd: workspace }, (v) => v),
    ).then(
      () => null,
      (error: unknown) => error,
    );
    const requests = await readJsonl<{ method: string }>(agent.log);
    const result: CaseResult = {
      command: agent.command,
      loadError: agent.loadError,
      loaded: requests.some((request) => request.method === "session/load"),
      missingSession: isMissingProviderSessionError(resumed, "acp"),
    };
    report.cases.push(result);
    assert.ok(resumed instanceof Error, `${agent.id}: the failed session/load fails thread/resume.`);
    assert.equal(result.loaded, true, `${agent.id}: the new process loads the saved session.`);
    assert.equal(
      result.missingSession,
      agent.missingSession,
      `${agent.id}: the ${agent.loadError} error ${agent.missingSession ? "replaces" : "keeps"} the session.`,
    );
  }

  const hermes = join(root, "hermes", "bin", "hermes");
  await installFakeAgent(hermes, "hermes-empty-reply", { FAKE_LOG: join(root, "hermes.jsonl") });
  for (const entry of HERMES_FLAVORS) {
    const hermesClient = new AcpAgentClient({ executable: hermes, version: "0.23.3", source: "managed" }, 20_000, {
      provider: entry.provider,
      flavor: entry.flavor,
      argv: ["acp"],
      env: {},
      label: HERMES_LABEL,
      signInMessage: "Sign in to the fake Hermes.",
      redactValues: () => ["test-secret-value"],
    });
    clients.push(hermesClient);
    hermesClient.start();
    const threadId = await startThread(hermesClient, { cwd: workspace });
    for (const turn of HERMES_TURNS) {
      const result = await runTurn(hermesClient, threadId, {
        text: turn.prompt,
        answerOptional: turn.answerOptional,
        timeoutMs: 30_000,
      });
      report.hermesEmptyReply.push({
        flavor: entry.name,
        prompt: turn.prompt,
        answerOptional: turn.answerOptional,
        ...result,
      });
      const name = `${entry.name} Hermes, ${turn.prompt}${turn.answerOptional ? ", answer optional" : ""}`;
      assert.equal(result.status, turn.status, `${name}: the turn status.`);
      assert.equal(result.reply, turn.reply, `${name}: the Hermes empty-reply notice is not the agent's reply.`);
      assert.equal(result.error, turn.error, `${name}: the turn error.`);
    }
    let cause: string | null = null;
    hermesClient.on("notification", (n) => {
      if (n.method === "error") cause = getString(n.params, "causeCode");
    });
    for (const [reason, expected] of HERMES_FAILURES) {
      cause = null;
      const result = await runTurn(hermesClient, threadId, { text: `FAIL:${reason}`, timeoutMs: 10_000 });
      report.hermesFailures.push({ flavor: entry.name, reason, cause });
      assert.equal(result.status, "failed", reason);
      assert.equal(cause, expected, `${entry.name} ${reason}: ${result.error}`);
      assert.ok(result.error);
      assert.doesNotMatch(result.error, /test-secret-value|admitted_turn_failed|__proto__/u);
      if (expected === "provider_internal_error")
        assert.equal(result.error, sourceText("error.provider.hermesTurnFailed"));
      else assert.notEqual(result.error, sourceText("error.provider.hermesTurnFailed"));
      if (reason === "SECRET") assert.match(result.error, /HTTP 403 \[redacted\]/u);
      if (reason === "PARTIAL_FAILURE") assert.match(result.reply, /^I checked one service\./u);
    }
    for (const [reason, expected] of HERMES_REPLY_CASES) {
      cause = null;
      const result = await runTurn(hermesClient, threadId, {
        text: `LEGACY:${reason}`,
        answerOptional: reason === "LIMIT",
        timeoutMs: 10_000,
      });
      report.hermesFailures.push({ flavor: entry.name, reason: `LEGACY:${reason}`, cause });
      assert.equal(result.status, expected ? "failed" : "completed", reason);
      assert.equal(cause, expected, reason);
      if (!expected) {
        assert.match(result.reply, /Provider said: HTTP 403/u);
        assert.equal(result.error, null);
      } else {
        assert.equal(result.reply, "", reason);
        assert.match(result.error ?? "", /HTTP [45]\d\d/u);
        assert.doesNotMatch(result.error ?? "", /test-secret-value/u);
        if (reason === "BUSY") assert.match(result.error ?? "", /\[redacted\]/u);
      }
    }
    const recovery = await runTurn(hermesClient, threadId, { text: "ANSWER", timeoutMs: 10_000 });
    assert.deepEqual(recovery, { status: "completed", reply: "Done.", error: null });
    cause = null;
    const lost = await runTurn(hermesClient, threadId, { text: "FAIL:GATEWAY", timeoutMs: 10_000 });
    assert.equal(lost.error, sourceText("error.provider.hermesConnectionLost"));
    assert.equal(cause, "network");
  }

  for (const flavor of NO_WORK_FLAVORS) {
    const client = new AcpAgentClient({ executable: hermes, version: "0.23.3", source: "managed" }, 20_000, {
      provider: "acp",
      flavor: customAgentFlavor(flavor),
      argv: ["acp"],
      env: {},
      label: "Custom agent",
      signInMessage: "Sign in to the fake agent.",
      redactValues: () => ["test-secret-value"],
    });
    clients.push(client);
    client.start();
    const threadId = await startThread(client, { cwd: workspace });
    let cause: string | null = null;
    client.on("notification", (n) => {
      if (n.method === "error") cause = getString(n.params, "causeCode");
    });
    if (flavor === "hermes") {
      cause = null;
      const resent = await runTurn(client, threadId, { text: `NOWORK:${RESENT_NOTICE}`, timeoutMs: 10_000 });
      report.noWorkNotices.push({ flavor, reply: RESENT_NOTICE, status: resent.status, cause, error: resent.error });
      assert.equal(resent.status, "failed", "custom hermes: a notice that is streamed and then sent again fails.");
      assert.equal(cause, "context_too_long", "custom hermes: the cause of the resent notice.");
      assert.equal(resent.error, BUDGET_NOTICE, "custom hermes: the resent notice is the turn error once.");
    }
    for (const [reply, expectedCause, expectedError] of NO_WORK_CASES) {
      cause = null;
      const result = await runTurn(client, threadId, { text: `NOWORK:${reply}`, timeoutMs: 10_000 });
      report.noWorkNotices.push({ flavor, reply, status: result.status, cause, error: result.error });
      const name = `custom ${flavor}, ${reply}`;
      assert.equal(result.status, expectedCause ? "failed" : "completed", `${name}: the turn status.`);
      assert.equal(cause, expectedCause, `${name}: the failure cause.`);
      assert.equal(result.error, expectedError, `${name}: the turn error is the provider notice.`);
      if (expectedCause) assert.equal(result.reply, "", `${name}: the notice is not the agent's reply.`);
      else assert.ok(result.reply.length > 0, `${name}: the answer stays the agent's reply.`);
    }
  }

  report.passed = true;
} finally {
  await stopClients(clients);
  await rm(root, { recursive: true, force: true });
  await mkdir(OUT, { recursive: true });
  await writeFile(join(OUT, "report.json"), `${JSON.stringify(report, null, 2)}\n`);
  process.stdout.write(`${JSON.stringify(report, null, 2)}\n`);
}
