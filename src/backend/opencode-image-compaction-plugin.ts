import { COMPACT_IMAGE_CONTEXT_SOURCE } from "./image-context-compaction";
import type { OpenCodePlugin } from "./opencode-plugin";

const PLUGIN_ID = "openbot-image-compaction";

export const OPENCODE_IMAGE_COMPACTION_PLUGIN: OpenCodePlugin = {
  id: PLUGIN_ID,
  source: `${COMPACT_IMAGE_CONTEXT_SOURCE}
const IMAGE_COUNT_LIMIT =
  /\\b(?:at most|no more than|maximum of) \\d+ image(?:s|\\(s\\))?(?![\\w-])|\\bmaximum number of images\\b|\\bnum(?:ber)? of images? is (?:larger|greater|more) than the limit:? \\d+\\b/iu;
const IMAGE_QUOTA_PERIOD =
  /\\b(?:per|a|each|every) (?:second|minute|hour|day|week|month)\\b|\\b(?:hourly|daily|weekly|monthly|quota)\\b/iu;
const IMAGE_COUNT_DIRECT =
  /\\b(?:at most|a maximum of) \\d+ image(?:s|\\(s\\))? may be provided\\b|\\btoo many images in (?:the |this |one )?(?:request|prompt|message)\\b|\\b\\d+ images\\b[^.\\n]{0,40}\\bexceed\\w* (?:the )?maximum of \\d+(?! ?(?:[kmg]i?b|bytes?|px|pixels?)\\b)(?: images| allowed)?\\b|\\b(?:request|prompt|message) (?:has|contains) more images than (?:the )?(?:limit|maximum) of \\d+\\b/iu;
const IMAGE_COUNT_DIRECT_LIMIT =
  /\\b(?:at most|a maximum of) (\\d+) image(?:s|\\(s\\))? may be provided\\b|\\b\\d+ images\\b[^.\\n]{0,40}\\bexceed\\w* (?:the )?maximum of (\\d+)(?! ?(?:[kmg]i?b|bytes?|px|pixels?)\\b)(?: images| allowed)?\\b|\\b(?:request|prompt|message) (?:has|contains) more images than (?:the )?(?:limit|maximum) of (\\d+)\\b/iu;
const IMAGE_COUNT_CLAUSE_LIMIT =
  /\\b(?:at most|no more than|(?:a )?maximum of) (\\d+) image(?:s|\\(s\\))?(?![\\w-])|\\bnum(?:ber)? of images? is (?:larger|greater|more) than the limit:? (\\d+)\\b|\\bmaximum number of images\\b[^.\\n]{0,20}(?:\\bis|:)\\s*(\\d+)\\b/iu;

const firstPositiveInt = (match) => {
  if (!match) return null;
  for (let index = 1; index < match.length; index += 1) {
    if (!match[index]) continue;
    const value = Number.parseInt(match[index], 10);
    if (Number.isFinite(value) && value >= 1) return value;
  }
  return null;
};

const isImageCountRefusal = (message) =>
  message
    .split(/[.;\\n]/u)
    .some((clause) => !IMAGE_QUOTA_PERIOD.test(clause) && (IMAGE_COUNT_DIRECT.test(clause) || IMAGE_COUNT_LIMIT.test(clause)));

const imageCountRefusalLimit = (message) => {
  for (const clause of message.split(/[.;\\n]/u)) {
    if (IMAGE_QUOTA_PERIOD.test(clause)) continue;
    const matched =
      firstPositiveInt(IMAGE_COUNT_DIRECT_LIMIT.exec(clause)) ??
      firstPositiveInt(IMAGE_COUNT_CLAUSE_LIMIT.exec(clause));
    if (matched !== null) return matched;
  }
  return null;
};

const modelKey = (model) => (model?.providerID && model?.id ? model.providerID + "/" + model.id : null);

export default {
  id: ${JSON.stringify(PLUGIN_ID)},
  async setup(context) {
    const watchedProviders = new Map();
    const modelLimits = new Map();

    const readRefusal = async (event) => {
      const { model, response } = event;
      if (response?.status !== 400) return;
      const key = modelKey(model);
      if (!key) return;
      const refusal = await response.clone().text().catch(() => "");
      if (!isImageCountRefusal(refusal)) return;
      const parsed = imageCountRefusalLimit(refusal);
      const previous = modelLimits.get(key) ?? IMAGE_COMPACTION_HIGH_WATER;
      const next =
        parsed !== null
          ? Math.max(1, Math.min(parsed, IMAGE_COMPACTION_HIGH_WATER))
          : Math.max(1, Math.floor(previous / 2));
      modelLimits.set(key, next);
    };

    const watchProvider = (providerID) => {
      if (!providerID) return undefined;
      const watching =
        watchedProviders.get(providerID) ?? context.session.hook("http.response", readRefusal, { providerID });
      watchedProviders.set(providerID, watching);
      return watching;
    };

    for (const request of ["context", "compaction", "generate"])
      await context.session.hook(request, async (event) => {
        if (event.model?.providerID) await watchProvider(event.model.providerID);
        if (!Array.isArray(event.messages)) return;
        const key = modelKey(event.model);
        const high = (key && modelLimits.get(key)) ?? IMAGE_COMPACTION_HIGH_WATER;
        const low = high < IMAGE_COMPACTION_HIGH_WATER ? Math.floor(high / 2) : IMAGE_COMPACTION_LOW_WATER;
        const messages = compactMessageImages(event.messages, high, low);
        if (messages !== event.messages) event.messages = messages;
      });
  },
};
`,
};
