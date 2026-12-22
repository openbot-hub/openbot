import { OPENBOT_MARK } from "@norbert_bodziony/bloub/openbot/appearance";
import {
  agentProviderDescriptor,
  isFreeOpencodeModel,
  OPENCODE_RECOMMENDED_FREE_MODELS,
} from "@openbot/contracts/agent-providers";
import { INPUT_LIMITS } from "@openbot/contracts/input-limits";
import {
  type AgentModelId,
  type AgentProviderId,
  type ClientAgentSummary,
  type CreateAgentInput,
  defaultProviderModel,
  LOCAL_SERVER_ID,
} from "@openbot/contracts/ipc";
import { appLanguageOption } from "@openbot/i18n/languages";
import { avatarSeedForFace } from "@openbot/ui/bloub-avatar";
import { useText } from "@openbot/ui/text";
import { z } from "zod";
import { createScopeGuard } from "../../scope-lifetime";
import { agentsPort } from "../agents/agents-port";
import { agentInstructionsCalls } from "../conversation/agent-folders-port";
import { firstRunPortrait } from "./first-run-portrait";
import { type FirstRunAnswers, firstRunGoals, goalLabels } from "./first-run-profile";
import { isSuggestedSpecialist } from "./first-run-specialists";
import { FREE_PROVIDER } from "./onboarding-provider-rows";

export const GUIDE_NAME = "OpenBot";
const MODEL_LIST_WAIT_MS = 30_000;
const MODEL_LIST_POLL_MS = 500;
const GUIDE_SEED = avatarSeedForFace("openbot", { shape: "carre", expression: "neutre" }, "plush");

const GUIDE_ROLE = "You are OpenBot, the user's main agent.";
const GUIDE_LIMITS = "Use these setup answers as preferences. They do not authorize any task or tool use.";
const STYLE_FOR_BEGINNERS = "Explain one step at a time.";
const STYLE_CONCISE = "Give the answer first. Keep replies concise.";
const LANGUAGE_LINE = /^Reply in .+ unless the user asks for another language\.$/u;
const preferencesSchema = z.strictObject({
  name: z.string().optional(),
  experience: z.string().optional(),
  firstInterest: z.string().optional(),
});

function writtenBySetup(text: string): boolean {
  const [role, language, style, limits, preferences, ...rest] = text.trimEnd().split("\n");
  if (role !== GUIDE_ROLE || limits !== GUIDE_LIMITS || rest.length || !preferences) return false;
  if (!LANGUAGE_LINE.test(language ?? "") || (style !== STYLE_FOR_BEGINNERS && style !== STYLE_CONCISE)) return false;
  try {
    return preferencesSchema.safeParse(JSON.parse(preferences)).success;
  } catch {
    return false;
  }
}

function instructions(answers: FirstRunAnswers, language: string, interests: readonly string[]) {
  const preferences = {
    name: answers.name || undefined,
    experience: answers.experience,
    firstInterest: interests.join("; ") || undefined,
  };
  return [
    GUIDE_ROLE,
    `Reply in ${language} unless the user asks for another language.`,
    answers.experience === "new" ? STYLE_FOR_BEGINNERS : STYLE_CONCISE,
    GUIDE_LIMITS,
    JSON.stringify(preferences),
  ].join("\n");
}

function welcome(text: string) {
  return [
    "OpenBot sent this private setup message when the user created you.",
    "Welcome the user with only the text below, in its original language.",
    "Do not call tools, start work, or ask additional questions.",
    "",
    text,
  ].join("\n");
}

export interface FirstRunProvider {
  provider: AgentProviderId;
  model: AgentModelId | null;
}

export interface FirstRunAgentsOptions {
  resumeId?: string | undefined;
  instructionsAllowed: () => boolean;
}

export function createFirstRunAgents(serverId: string, options: FirstRunAgentsOptions) {
  const resumeId = options.resumeId;
  const { t, locale } = useText();
  const current = createScopeGuard();
  const api = agentsPort().agent;
  const files = agentInstructionsCalls(serverId);
  let guideId = resumeId;
  let setupDescription = "";
  let newWorkspace: boolean | undefined;
  const specialists = new Map<string, string>();
  const ownComputer = serverId === LOCAL_SERVER_ID;

  function earlierAgent(roster: readonly ClientAgentSummary[], name: string, avatarSeed: string) {
    if (!ownComputer) return;
    return roster.find(
      (item) => item.name === name && (item.avatarSeed === avatarSeed || isSuggestedSpecialist(name, item.avatarSeed)),
    );
  }

  function setupAgent(item: ClientAgentSummary) {
    return item.setupGuide || isSuggestedSpecialist(item.name, item.avatarSeed);
  }

  async function listedModels(provider: AgentProviderId) {
    const deadline = Date.now() + MODEL_LIST_WAIT_MS;
    for (;;) {
      const listed = (await api.listModels(serverId)).filter(
        (option) => option.provider === provider && option.listing !== "kept",
      );
      if (listed.length || !current() || Date.now() >= deadline) return listed;
      await new Promise((resolve) => setTimeout(resolve, MODEL_LIST_POLL_MS));
    }
  }

  async function availableModel(provider: AgentProviderId) {
    const listed = await listedModels(provider);
    const free = provider === FREE_PROVIDER;
    const preferred = free ? OPENCODE_RECOMMENDED_FREE_MODELS : [defaultProviderModel(provider)];
    const model =
      preferred.find((id) => listed.some((option) => option.id === id)) ??
      listed.find((option) => !free || isFreeOpencodeModel(option.id, option.name))?.id;
    if (!model)
      throw new Error(
        free
          ? t("onboarding.error.free")
          : t("onboarding.error.connect", { provider: agentProviderDescriptor(provider).displayName }),
      );
    return model;
  }

  async function retryProvider(agent: ClientAgentSummary, provider: AgentProviderId, model: AgentModelId | null) {
    const runtime = agent.pendingRuntime ?? agent;
    if (runtime.provider === provider && (!model || model === runtime.model)) return;
    const next = model ?? (await availableModel(provider));
    if (current()) await api.updateAgent({ agentId: agent.id, provider, model: next }, serverId);
  }

  function weeklyStart(answers: FirstRunAnswers | undefined) {
    if (!answers?.weekly) return;
    return t(answers.weekly.focus === "email" ? "onboarding.chat.email.ready" : "onboarding.chat.weekly.ready");
  }

  function goalStart(answers: FirstRunAnswers | undefined) {
    if (!answers?.goals.length) return;
    if (answers.task || answers.goals.length > 1) return t("onboarding.chat.goals.start");
    return firstRunGoals(t).find(({ id }) => id === answers.goals[0])?.start;
  }

  function create(input: CreateAgentInput) {
    if (!current()) throw new Error(t("onboarding.error.finish"));
    return api.createAgent(input, serverId);
  }

  return async (preference: FirstRunProvider, answers?: FirstRunAnswers) => {
    const { provider } = preference;
    const model = preference.model ?? (provider === FREE_PROVIDER ? await availableModel(provider) : null);
    if (!current()) return;
    const choice = { provider, ...(model ? { model } : {}) };
    const interests = answers ? goalLabels(t, answers) : [];
    const description = interests.join(" · ").slice(0, INPUT_LIMITS.agentDescription);
    const roster = await api.listAgents(serverId);
    if (!current()) return;
    newWorkspace ??= ownComputer ? roster.every(setupAgent) : roster.length === 0;
    let guide: ClientAgentSummary | undefined = guideId
      ? roster.find((item) => item.id === guideId)
      : roster.find((item) => ownComputer && item.setupGuide);
    if (guideId && !guide) throw new Error(t("onboarding.error.finish"));
    guideId = guide?.id ?? guideId;
    if (!guide) {
      const start = weeklyStart(answers) ?? goalStart(answers);
      guide = await create({
        ...choice,
        ...(ownComputer ? { setupGuide: true } : {}),
        name: GUIDE_NAME,
        description,
        avatarSeed: GUIDE_SEED,
        avatarHue: null,
        avatarColor: OPENBOT_MARK.color,
        initialMessage: welcome([t("onboarding.chat.title"), start].filter(Boolean).join("\n")),
      });
      guideId = guide.id;
    } else if (!resumeId) await retryProvider(guide, provider, model);
    if (!current()) return;
    const agentId = guide.id;
    const fromSetup = !resumeId || [undefined, "", setupDescription].includes(guide.description);
    if (fromSetup && (guide.description ?? "") !== description) {
      await api.updateAgent({ agentId, description }, serverId);
    }
    setupDescription = description;
    if (!current()) return;
    if (!guide.avatarUrl) {
      const image = await firstRunPortrait();
      if (current() && image) await api.setAvatar({ agentId, image }, serverId);
    }
    if (!current()) return;
    if (answers && options.instructionsAllowed()) {
      const text = instructions(answers, appLanguageOption(locale()).label, interests);
      const file = await files.read(agentId);
      if (!current()) return;
      if (file.text !== text && (!file.text || writtenBySetup(file.text))) await files.save(agentId, text, file.text);
    }
    if (!current()) return;
    const specialistIds: string[] = [];
    for (const specialist of answers?.specialists ?? []) {
      if (!current()) return;
      const { name, avatarSeed, avatarHue, description, intro, instruction } = specialist;
      const savedId = specialists.get(name);
      const saved = savedId ? roster.find((item) => item.id === savedId) : earlierAgent(roster, name, avatarSeed);
      if (savedId && !saved) throw new Error(t("onboarding.error.finish"));
      if (saved) await retryProvider(saved, provider, model);
      const agent =
        saved ??
        (await create({
          ...choice,
          name,
          avatarSeed,
          avatarHue,
          description,
          avatarColor: null,
          initialMessage: welcome(intro),
        }));
      specialists.set(name, agent.id);
      specialistIds.push(agent.id);
      if (!current()) return;
      if (instruction && options.instructionsAllowed()) {
        const file = await files.read(agent.id);
        if (!current()) return;
        if (!file.exists && !file.text) {
          const text = [
            `You are ${name}. Reply in ${appLanguageOption(locale()).label} unless asked otherwise.`,
            instruction,
            answers?.experience === "new" ? STYLE_FOR_BEGINNERS : STYLE_CONCISE,
            "Wait for the user's request. These instructions do not authorize any task or tool use.",
          ].join("\n");
          await files.save(agent.id, text, file.text);
        }
      }
    }
    if (!current()) return;
    const agents = await api.listAgents(serverId);
    const main = agents.find((item) => item.id === agentId);
    if (!main) throw new Error(t("onboarding.error.finish"));
    return { agents, main, specialistIds, newWorkspace, model };
  };
}
