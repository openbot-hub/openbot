import { spawn, spawnSync } from "node:child_process";
import { mkdir, mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { isAbsolute, join } from "node:path";
import { createInterface } from "node:readline";

const usageMethod = "_kiro/account/getUsage";
const flags = process.argv.slice(2);
if (flags.some((flag) => flag !== "--signed-in") || flags.length > 1) {
  throw new Error("Usage: node scripts/kiro-native-smoke.mjs [--signed-in]");
}
const signedIn = flags.includes("--signed-in");
if (
  signedIn &&
  ["KIRO_HOME", "KIRO_AGENT_CONFIG_DIR", "KIRO_TEST_AGENTS_DIR", "KIRO_AUTH_PORTAL_URL", "KIRO_API_KEY"].some(
    (key) => process.env[key],
  )
) {
  throw new Error("Use the normal local CLI login without a custom account or agent directory for this smoke check");
}
const binary = process.env.KIRO_CLI_BIN || "kiro-cli";
if (binary !== "kiro-cli" && !isAbsolute(binary)) {
  throw new Error("Set KIRO_CLI_BIN to an absolute executable path");
}
if (!signedIn && process.platform !== "linux") {
  throw new Error("Run the signed-out check in a clean Linux container with no OS keychain");
}

const root = await mkdtemp(join(tmpdir(), "kiro-native-smoke-"));
const cwd = join(root, "workspace");
const home = join(root, "home");
const emptyAgents = join(root, "agents");
const env = Object.fromEntries(
  Object.entries(process.env).filter(([key]) =>
    [
      "PATH",
      "SystemRoot",
      "WINDIR",
      "PATHEXT",
      "LANG",
      "LC_ALL",
      "HTTP_PROXY",
      "HTTPS_PROXY",
      "NO_PROXY",
      "SSL_CERT_FILE",
      "SSL_CERT_DIR",
      "NODE_EXTRA_CA_CERTS",
    ].includes(key),
  ),
);
if (signedIn) {
  for (const key of [
    "HOME",
    "USERPROFILE",
    "APPDATA",
    "LOCALAPPDATA",
    "XDG_CONFIG_HOME",
    "XDG_DATA_HOME",
    "XDG_STATE_HOME",
    "XDG_CACHE_HOME",
    "XDG_RUNTIME_DIR",
    "DBUS_SESSION_BUS_ADDRESS",
  ]) {
    if (process.env[key]) env[key] = process.env[key];
  }
} else {
  Object.assign(env, {
    HOME: home,
    XDG_CONFIG_HOME: join(home, ".config"),
    XDG_DATA_HOME: join(home, ".local/share"),
    XDG_STATE_HOME: join(home, ".local/state"),
    XDG_CACHE_HOME: join(home, ".cache"),
    AWS_EC2_METADATA_DISABLED: "true",
  });
}
let child;
let finished;
let stderrBytes = 0;
const report = {
  mode: signedIn ? "signed-in" : "isolated",
  version: null,
  initialize: false,
  quota: "not-run",
  whoamiExit: null,
  promptRequests: 0,
};
const pending = new Map();
let sequence = 0;
function failOutstanding(label) {
  for (const item of pending.values()) item.reject(new Error(label));
  pending.clear();
}
function request(method, params) {
  if (method !== "initialize" && method !== usageMethod) throw new Error("Unsupported smoke operation");
  return new Promise((resolve, reject) => {
    const id = ++sequence;
    const timer = setTimeout(() => {
      pending.delete(id);
      reject(new Error(`Timed out: ${method}`));
    }, 45000);
    const settle = (fn, value) => {
      clearTimeout(timer);
      fn(value);
    };
    pending.set(id, { resolve: (x) => settle(resolve, x), reject: (x) => settle(reject, x) });
    child.stdin.write(`${JSON.stringify({ jsonrpc: "2.0", id, method, params })}\n`, (e) => {
      if (e) {
        pending.get(id)?.reject(new Error(`Could not send: ${method}`));
        pending.delete(id);
      }
    });
  });
}
try {
  await mkdir(cwd);
  await mkdir(home);
  await mkdir(emptyAgents, { mode: 0o700 });
  env.KIRO_AGENT_CONFIG_DIR = emptyAgents;
  env.TMPDIR = root;
  const options = { env, cwd, encoding: "utf8", timeout: 12000, maxBuffer: 256 * 1024, input: "" };
  const version = spawnSync(binary, ["--version"], options);
  if (version.status !== 0) throw new Error("Kiro CLI not executable or --version failed");
  report.version = String(version.stdout).match(/\b\d+\.\d+\.\d+(?:[-+][a-zA-Z0-9.-]+)?\b/)?.[0] || null;
  if (!report.version) throw new Error("No Kiro version was reported");
  const who = spawnSync(binary, ["whoami", "--format", "json"], options);
  report.whoamiExit = who.status;
  if (signedIn && who.status !== 0) throw new Error("Sign in with Kiro before using --signed-in");
  child = spawn(binary, ["acp", "--agent-engine=v3", "--workspace-trust=untrusted"], {
    env,
    cwd,
    stdio: ["pipe", "pipe", "pipe"],
  });
  finished = new Promise((done) => child.once("close", done));
  child.on("error", () => failOutstanding("Cannot launch Kiro V3"));
  child.once("close", () => failOutstanding("Kiro V3 exited"));
  child.stdin.on("error", () => failOutstanding("Kiro input closed"));
  child.stderr.on("data", (chunk) => {
    stderrBytes += chunk.length;
  });
  const lines = createInterface({ input: child.stdout, crlfDelay: Infinity });
  lines.on("line", (line) => {
    let value;
    try {
      value = JSON.parse(line);
    } catch {
      return;
    }
    if (!value || typeof value !== "object" || value.jsonrpc !== "2.0") return;
    if (typeof value.method === "string") {
      if (value.id !== undefined) {
        child.stdin.write(
          `${JSON.stringify({
            jsonrpc: "2.0",
            id: value.id,
            error: {
              code: -32601,
              message: "Smoke client offers no-side-effect handlers only",
            },
          })}\n`,
        );
      }
      return;
    }
    const item = pending.get(value.id);
    if (!item) return;
    pending.delete(value.id);
    item.resolve(value);
  });
  const init = await request("initialize", {
    protocolVersion: 1,
    clientInfo: { name: "openbot-kiro-smoke", version: "1" },
    clientCapabilities: {},
  });
  if (init.error || init.result?.protocolVersion !== 1 || !init.result?.agentCapabilities) {
    throw new Error("V3 did not return ACP protocol version 1 with agent capabilities");
  }
  report.initialize = true;
  const methods = init.result.agentCapabilities?._meta?.kiro?.extensionMethods;
  if (!Array.isArray(methods) || !methods.includes(usageMethod)) {
    report.quota = "not-advertised";
    report.accountFallback = "not tested by this V3-only smoke";
  } else {
    const response = await request(usageMethod, {});
    if (response.error) {
      report.quota = "rpc-rejected";
      if (Number.isInteger(response.error.code)) report.rpcCode = response.error.code;
      if (signedIn) throw new Error("The authenticated quota request was rejected");
    } else if (response.result && typeof response.result === "object" && !Array.isArray(response.result)) {
      const result = response.result.data;
      const pool =
        Array.isArray(result?.usageBreakdowns) &&
        result.usageBreakdowns.some(
          (x) =>
            (x?.resourceType === "CREDIT" || (!x?.resourceType && x?.displayName === "Credits")) &&
            x?.hasLimit !== false &&
            typeof x?.used === "number" &&
            Number.isFinite(x.used) &&
            x.used >= 0 &&
            typeof x?.limit === "number" &&
            Number.isFinite(x.limit) &&
            x.limit > 0,
        );
      report.quota = pool ? "meter-present" : "no-bounded-meter";
      report.resetPresent = typeof result?.billingCycleReset === "string" && result.billingCycleReset.length > 0;
      if (signedIn && !pool) report.accountLimit = "not provided";
    } else {
      report.quota = "unexpected-result";
      throw new Error("The account quota response was not an object");
    }
  }
} catch (error) {
  report.failure = error instanceof Error ? error.message : "Smoke check failed";
  process.exitCode = 1;
} finally {
  if (child) {
    child.stdin.end();
    if (child.exitCode === null && child.signalCode === null) {
      const kill = setTimeout(() => child.kill("SIGKILL"), 2000);
      try {
        await finished;
      } finally {
        clearTimeout(kill);
      }
    }
  }
  await rm(root, { recursive: true, force: true });
  console.log(JSON.stringify({ ...report, stderrBytes }));
}
