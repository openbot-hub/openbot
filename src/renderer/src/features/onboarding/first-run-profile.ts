import { AGENT_PROVIDERS, agentProviderDescriptor } from "@openbot/contracts/agent-providers";
import type { AgentPromptQuestion, AgentProviderId } from "@openbot/contracts/ipc";
import type { AppTranslate } from "@openbot/i18n";
import type { FirstRunSpecialist } from "./first-run-specialists";
import { weeklyFollowUp, weeklyTopics } from "./first-run-weekly";

export const setupQuestions = ["plan", "work", "name", "experience"] as const;
export type FirstRunPlan = AgentProviderId | "other" | "free";
const PLAN_PROVIDERS = ["codex", "claude", "antigravity"] as const satisfies readonly AgentProviderId[];
const TYPED_PROVIDERS = AGENT_PROVIDERS.filter((provider) => provider !== "opencode" && provider !== "acp");
export type OnboardingFocus = "daily" | "email" | "research" | "writing" | "coding";
export const GOAL_IDS = ["week", "meals", "inbox", "shopping", "summary", "letter", "app"] as const;
export type GoalId = (typeof GOAL_IDS)[number];
export type SetupOffer = "email" | "dictation";
export type Experience = "new" | "familiar" | "expert";
export type FirstRunPage = "schedule" | "crm" | "library";
export type PhonePlatform = "ios" | "android";
export type SetupQuestion =
  | (typeof setupQuestions)[number]
  | "computer"
  | "tools"
  | "topic"
  | "notify"
  | "phone"
  | "agents";
export type FirstRunChatStep = SetupQuestion | "connect" | "done";
export type FirstRunPick = { index: number } | { text: string };

export type PickStep = Exclude<SetupQuestion, "work" | "name" | "tools" | "agents">;

export interface FirstRunDraft {
  step: FirstRunChatStep;
  detail?: "permission" | "install" | undefined;
  goals: GoalId[];
  task: string;
  picks: Partial<Record<PickStep, FirstRunPick | undefined>>;
  pages: FirstRunPage[];
  name: string;
  connectedPhone: string;
  applied: boolean;
}

export function pickLabel(options: readonly { label: string }[], pick: FirstRunPick | undefined): string {
  if (!pick) return "";
  return "text" in pick ? pick.text : (options[pick.index]?.label ?? "");
}

export interface FirstRunAnswers {
  name: string;
  experience?: Experience | undefined;
  goals: GoalId[];
  task: string;
  offer?: SetupOffer | undefined;
  specialists: FirstRunSpecialist[];
  pages: Partial<Record<FirstRunPage, boolean>>;
  phone?: PhonePlatform | undefined;
  weekly?: { name: string; instruction: string; inbox: boolean } | undefined;
}

const goalFocus = {
  week: "daily",
  meals: "daily",
  inbox: "email",
  shopping: "research",
  summary: "research",
  letter: "writing",
  app: "coding",
} as const satisfies Record<GoalId, OnboardingFocus>;

const typedFocus = [
  ["daily", /\b(meals?|recipes?|trips?|travel|holidays?|shopping|errands?|everyday)\b/iu],
  ["email", /\b(inbox|e-?mails?|repl(?:y|ies)|gmail)\b/iu],
  ["research", /\b(research|compar(?:e|ing|ison)|search|sources|study)\b/iu],
  ["writing", /\b(writ(?:e|ing)|edit(?:ing)?|drafts?|documents?|posts?|notes)\b/iu],
  ["coding", /\b(cod(?:e|ing)|software|programming|bugs?|developers?|development)\b/iu],
] as const satisfies readonly (readonly [OnboardingFocus, RegExp])[];

export function goalFocuses(goals: readonly GoalId[], task: string): OnboardingFocus[] {
  const typed = typedFocus.find(([, matches]) => matches.test(task))?.[0];
  return Array.from(new Set([...goals.map((goal) => goalFocus[goal]), ...(typed ? [typed] : [])]));
}

export function firstRunGoals(t: AppTranslate) {
  const texts = {
    week: {
      label: t("onboarding.chat.goals.week.label"),
      start: t("onboarding.chat.goals.week.start"),
      starter: t("onboarding.chat.goals.week.starter"),
      example: t("onboarding.chat.goals.week.example"),
    },
    meals: {
      label: t("onboarding.chat.goals.meals.label"),
      start: t("onboarding.chat.goals.meals.start"),
      starter: t("onboarding.chat.goals.meals.starter"),
      example: t("onboarding.chat.goals.meals.example"),
    },
    inbox: {
      label: t("onboarding.chat.goals.inbox.label"),
      start: t("onboarding.chat.goals.inbox.start"),
      starter: t("onboarding.chat.goals.inbox.starter"),
      example: t("onboarding.chat.goals.inbox.example"),
    },
    shopping: {
      label: t("onboarding.chat.goals.shopping.label"),
      start: t("onboarding.chat.goals.shopping.start"),
      starter: t("onboarding.chat.goals.shopping.starter"),
      example: t("onboarding.chat.goals.shopping.example"),
    },
    summary: {
      label: t("onboarding.chat.goals.summary.label"),
      start: t("onboarding.chat.goals.summary.start"),
      starter: t("onboarding.chat.goals.summary.starter"),
      example: t("onboarding.chat.goals.summary.example"),
    },
    letter: {
      label: t("onboarding.chat.goals.letter.label"),
      start: t("onboarding.chat.goals.letter.start"),
      starter: t("onboarding.chat.goals.letter.starter"),
      example: t("onboarding.chat.goals.letter.example"),
    },
    app: {
      label: t("onboarding.chat.goals.app.label"),
      start: t("onboarding.chat.goals.app.start"),
      starter: t("onboarding.chat.goals.app.starter"),
      example: t("onboarding.chat.goals.app.example"),
    },
  } as const satisfies Record<GoalId, { label: string; start: string; starter: string; example: string }>;
  return GOAL_IDS.map((id) => ({ id, focus: goalFocus[id], ...texts[id] }));
}

export function goalLabels(t: AppTranslate, { goals, task }: { goals: readonly GoalId[]; task: string }): string[] {
  const labels = firstRunGoals(t)
    .filter(({ id }) => goals.includes(id))
    .map(({ label }) => label);
  return task ? [...labels, task] : labels;
}

export function firstRunQuestion(
  id: string,
  text: string,
  options: readonly { label: string; description?: string }[],
  settings: Pick<AgentPromptQuestion, "multiSelect" | "detail"> = {},
): AgentPromptQuestion[] {
  return [
    {
      id,
      header: text,
      question: text,
      isSecret: false,
      ...settings,
      options: options.map(({ label, description }) => ({ label, description: description ?? "" })),
    },
  ];
}

function wholeWord(text: string): RegExp {
  return new RegExp(`(^|[^\\p{L}\\p{N}])${text.replace(/[.*+?^${}()|[\]\\]/gu, "\\$&")}($|[^\\p{L}\\p{N}])`, "iu");
}

function typedProvider(answer: string): AgentProviderId | undefined {
  return TYPED_PROVIDERS.find((provider) =>
    [provider, agentProviderDescriptor(provider).displayName].some((name) => wholeWord(name).test(answer)),
  );
}

function firstRunPlans(t: AppTranslate) {
  return [
    ...PLAN_PROVIDERS.map((plan) => ({ plan, label: agentProviderDescriptor(plan).displayName })),
    { plan: "free", label: t("onboarding.chat.plans.free") },
  ] as const satisfies readonly { plan: FirstRunPlan; label: string }[];
}

export function firstRunQuestions(
  t: AppTranslate,
  work: { goals: readonly GoalId[]; task: string },
  available: { crm: boolean; email: boolean; routines: boolean },
) {
  const plans = firstRunPlans(t);
  const levels = [
    { level: "new", label: t("onboarding.chat.levels.new"), guidance: t("onboarding.chat.guidance.new") },
    {
      level: "familiar",
      label: t("onboarding.chat.levels.familiar"),
      guidance: t("onboarding.chat.guidance.familiar"),
    },
    { level: "expert", label: t("onboarding.chat.levels.expert"), guidance: t("onboarding.chat.guidance.expert") },
  ] as const;
  const focuses = goalFocuses(work.goals, work.task);
  const weeklyFocuses = focuses.filter((focus) => focus !== "email" || available.email);
  const weekly = weeklyFollowUp(t, weeklyFocuses, work.task);
  const mainFocus = weeklyFocuses[0];
  const computer = [{ label: t("onboarding.chat.computer.yes") }, { label: t("onboarding.chat.computer.no") }] as const;
  const schedule = {
    page: "schedule",
    label: t("app.rail.schedule"),
    description: available.routines
      ? mainFocus
        ? weeklyTopics(t, mainFocus).schedule
        : t("onboarding.chat.tools.schedule")
      : t("routine.calendar.upcoming"),
  } as const;
  const crm = { page: "crm", label: t("app.rail.crm"), description: t("onboarding.chat.tools.crm") } as const;
  const library = {
    page: "library",
    label: t("app.rail.library"),
    description: t("onboarding.chat.tools.library"),
  } as const;
  const suggested =
    focuses[0] === "writing" || focuses[0] === "coding" ? [library, schedule, crm] : [schedule, library, crm];
  const tools = suggested.filter(({ page }) => page !== "crm" || available.crm);
  const notify = [{ label: t("onboarding.chat.notify.yes") }, { label: t("onboarding.chat.notify.no") }] as const;
  const phones = [
    { platform: "ios", label: t("sidebar.mobileApp.iphone") },
    { platform: "android", label: t("sidebar.mobileApp.android") },
    { platform: undefined, label: t("onboarding.chat.phone.no") },
  ] as const satisfies readonly { platform: PhonePlatform | undefined; label: string }[];
  return {
    plan: firstRunQuestion("plan", t("onboarding.chat.plan"), plans, { detail: t("onboarding.history.privacy") }),
    planChoice: (answer: string): FirstRunPlan =>
      plans.find((item) => item.label === answer)?.plan ?? typedProvider(answer) ?? "other",
    experience: firstRunQuestion("experience", t("onboarding.chat.experience"), levels),
    computer: firstRunQuestion("computer", t("onboarding.chat.computer.question"), computer),
    computerAllowed: (answer: string) => answer === computer[0].label,
    tools: firstRunQuestion("tools", t("onboarding.chat.tools.question"), tools, {
      multiSelect: true,
      detail: t("onboarding.chat.tools.detail"),
    }),
    pages: tools,
    weekly,
    topic: weekly ? firstRunQuestion("topic", weekly.question, weekly.options) : undefined,
    notify: firstRunQuestion("notify", t("onboarding.chat.notify.question"), notify),
    notifyAllowed: (answer: string) => answer === notify[0].label,
    phone: firstRunQuestion("phone", t("onboarding.chat.phone.question"), phones),
    phonePlatform: (answer: string) => phones.find((item) => item.label === answer)?.platform,
    level: (answer: string) => levels.find((item) => item.label === answer),
    focuses,
  };
}
