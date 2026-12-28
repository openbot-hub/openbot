import type { OpenCodePlugin } from "./opencode-plugin";

const PLUGIN_ID = "openbot-thinking-limit";

const OPENCODE_DEFAULT_OUTPUT_LIMIT = 32_000;

const THINKING_OVER_LIMIT =
  /\bmax_completion_tokens\b[^a-z]{1,40}must be greater than thinking_budget\b[^a-z\d]{0,5}(\d+)/iu;

export function thinkingTokensOverLimit(message: string): string | null {
  return THINKING_OVER_LIMIT.exec(message)?.[1] ?? null;
}

export const OPENCODE_THINKING_LIMIT_PLUGIN: OpenCodePlugin = {
  id: PLUGIN_ID,
  source: `const THINKING_OVER_LIMIT = ${THINKING_OVER_LIMIT};
const modelsWithoutLimit = new Set();
const sessionsWithoutLimit = new Set();
const sessionsToResend = new Set();
const firstRefusals = new Map();

const modelKey = (model) => model.providerID + "/" + model.id;
const answer = (text, response, status) =>
  new Response(text, {
    status,
    headers: { "content-type": response.headers.get("content-type") ?? "application/json" },
  });

export default {
  id: ${JSON.stringify(PLUGIN_ID)},
  async setup(context) {
    const savedLimits = new Map(Object.entries(context.options.savedLimits ?? {}));
    const watchedProviders = new Set();

    const hasSavedLimit = async (model) => {
      const key = modelKey(model);
      if (!savedLimits.has(key)) {
        const listed = await context.model.list();
        const found = (listed.data ?? listed).find((item) => modelKey(item) === key);
        savedLimits.set(key, found?.limit?.output !== ${OPENCODE_DEFAULT_OUTPUT_LIMIT});
      }
      return savedLimits.get(key);
    };

    const readResponse = async (event) => {
      const { model, response, sessionID } = event;
      if (response.ok) firstRefusals.delete(sessionID);
      if (response.status !== 400) return;
      const firstRefusal = firstRefusals.get(sessionID);
      if (sessionsWithoutLimit.has(sessionID)) {
        if (firstRefusal === undefined) return;
        firstRefusals.delete(sessionID);
        modelsWithoutLimit.delete(modelKey(model));
        event.response = answer(firstRefusal, response, 400);
        return;
      }
      if (await hasSavedLimit(model)) return;
      const refusal = await response.clone().text();
      if (!THINKING_OVER_LIMIT.test(refusal)) return;
      modelsWithoutLimit.add(modelKey(model));
      firstRefusals.set(sessionID, refusal);
      sessionsToResend.add(sessionID);
      event.response = answer(refusal, response, 503);
    };

    for (const request of ["context", "compaction", "generate"])
      await context.session.hook(request, async (event) => {
        const { model, options, sessionID } = event;
        sessionsWithoutLimit.delete(sessionID);
        if (await hasSavedLimit(model).catch(() => true)) return;
        if (!watchedProviders.has(model.providerID)) {
          watchedProviders.add(model.providerID);
          await context.session.hook("http.response", readResponse, { providerID: model.providerID });
        }
        if (!modelsWithoutLimit.has(modelKey(model))) return;
        delete options.maxTokens;
        sessionsWithoutLimit.add(sessionID);
      });

    await context.session.hook("retry", (event) => {
      if (sessionsToResend.delete(event.sessionID)) event.decision = { retry: true, delay: 0 };
    });
  },
};
`,
};
