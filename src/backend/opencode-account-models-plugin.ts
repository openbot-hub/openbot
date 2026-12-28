import { OPENCODE_GO_PROVIDER } from "./opencode-config";
import type { OpenCodePlugin } from "./opencode-plugin";

const PLUGIN_ID = "openbot-account-models";

export const OPENCODE_ACCOUNT_MODELS_FILE = "saved-models.json";

export const OPENCODE_ACCOUNT_MODELS_PLUGIN: OpenCodePlugin = {
  id: PLUGIN_ID,
  source: `import { readFileSync, renameSync, rmSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

const GO = ${JSON.stringify(OPENCODE_GO_PROVIDER)};
const ACCOUNT = "opencode";
const FILE = fileURLToPath(new URL(${JSON.stringify(`./${OPENCODE_ACCOUNT_MODELS_FILE}`)}, import.meta.url));
const DEFAULT_SERVER = "https://opencode.ai/console";
const ANSWER_LIMIT_MS = 60_000;
const SECRET_NAME = /authorization|cookie|api[-_]?key|secret|password|token$/iu;
const SENT_VALUES = new Set(["settings", "headers", "options", "body"]);

const withoutSecrets = (value, sent = false) => {
  if (Array.isArray(value)) return value.map((item) => withoutSecrets(item, sent));
  if (value === null || typeof value !== "object") return value;
  return Object.fromEntries(
    Object.entries(value)
      .filter(([name]) => !sent || !SECRET_NAME.test(name))
      .map(([name, item]) => [name, withoutSecrets(item, sent || SENT_VALUES.has(name))]),
  );
};

const readSaved = () => {
  try {
    const saved = JSON.parse(readFileSync(FILE, "utf8"));
    return saved?.info?.id === GO && Array.isArray(saved.models) ? saved : null;
  } catch {
    return null;
  }
};

const removeFile = (file) => {
  try {
    rmSync(file, { force: true });
  } catch {}
};

const writeSaved = (saved) => {
  const text = JSON.stringify(saved);
  try {
    if (readFileSync(FILE, "utf8") === text) return;
  } catch {}
  const temporary = FILE + "." + process.pid + ".tmp";
  try {
    writeFileSync(temporary, text, { mode: 0o600 });
    renameSync(temporary, FILE);
  } catch {
    removeFile(temporary);
  }
};

const readSignIn = async (context) => {
  try {
    const connection = (await context.integration.get({ integrationID: ACCOUNT })).data.connections[0];
    if (connection?.type !== "credential" || connection.status) return null;
    const credential = await context.integration.connection.resolve(connection);
    const secret = credential?.type === "oauth" ? credential.access : credential?.key;
    if (!secret) return null;
    const { server = DEFAULT_SERVER, orgID } = credential.metadata ?? {};
    const headers = { authorization: "Bearer " + secret, ...(orgID ? { "x-org-id": orgID } : {}) };
    return { account: JSON.stringify([connection.id, server, orgID ?? null]), connection, server, headers };
  } catch {
    return null;
  }
};

const accountHasNoGo = async ({ server, headers }) => {
  try {
    const address = server.replace(/^https:\\/\\/console\\.opencode\\.ai(?=\\/|$)/u, DEFAULT_SERVER);
    const response = await fetch(address + "/api/v2/config", { headers, signal: AbortSignal.timeout(ANSWER_LIMIT_MS) });
    const answer = await response.json();
    return response.ok ? !answer?.providers?.[GO] : [401, 403, 404].includes(response.status);
  } catch {
    return false;
  }
};

export default {
  id: ${JSON.stringify(PLUGIN_ID)},
  async setup(context) {
    let signIn = await readSignIn(context);
    let refusedAccount = null;
    let checkedAccount = null;

    const forget = (account) => {
      refusedAccount = account;
      if (readSaved()?.account === account) removeFile(FILE);
    };
    const save = async (info, models, sourceConnection) => {
      const current = await readSignIn(context);
      if (current?.connection.id !== sourceConnection.id) return;
      const allowed = new Set(
        (await context.model.list()).data.filter((model) => model.providerID === GO).map((model) => model.id),
      );
      const offered = models.filter((model) => allowed.has(model.id));
      if (offered.length === 0) return forget(current.account);
      refusedAccount = null;
      writeSaved(withoutSecrets({ account: current.account, info, models: offered }));
    };
    const check = async (account) => {
      if (checkedAccount === account) return;
      const current = await readSignIn(context);
      if (current?.account !== account) return;
      checkedAccount = account;
      if (!(await accountHasNoGo(current))) return;
      forget(account);
      await context.provider.reload();
    };
    const followSignIn = async () => {
      const current = await readSignIn(context);
      if (current?.account === signIn?.account) return;
      signIn = current;
      await context.provider.reload();
    };
    const later = (work) => void setTimeout(() => void work().catch(() => {}), 0);

    await context.provider.transform((providers) => {
      later(followSignIn);
      const listed = providers.get(GO);
      if (listed?.sourceConnection) {
        const models = [...listed.models.values()];
        later(() => save(listed.provider, models, listed.sourceConnection));
        return;
      }
      if (!signIn || signIn.account === refusedAccount || listed?.provider.settings?.apiKey) return;
      if (providers.list().some((entry) => entry.sourceConnection?.id === signIn.connection.id)) {
        forget(signIn.account);
        return;
      }
      const saved = readSaved();
      if (saved?.account !== signIn.account) return;
      providers.add({ info: saved.info, models: saved.models, sourceConnection: signIn.connection });
      later(() => check(saved.account));
    });
  },
};
`,
};
