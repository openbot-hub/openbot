import { AGENT_PROVIDERS, agentProviderDescriptor } from "@openbot/contracts/agent-providers";
import type { AgentPromptQuestion, AgentProviderId } from "@openbot/contracts/ipc";
import type { AppTranslate } from "@openbot/i18n";
import type { FirstRunSpecialist } from "./first-run-specialists";
import { weeklyFollowUp } from "./first-run-weekly";

export const setupQuestions = ["plan", "work", "name", "experience"] as const;
export type FirstRunPlan = AgentProviderId | "other" | "free";
const PLAN_PROVIDERS = ["codex", "claude", "antigravity"] as const satisfies readonly AgentProviderId[];
const TYPED_PROVIDERS = AGENT_PROVIDERS.filter((provider) => provider !== "opencode" && provider !== "acp");
export type OnboardingFocus = "daily" | "email" | "research" | "writing" | "coding";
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

export type PickStep = Exclude<SetupQuestion, "name" | "tools" | "agents">;

export interface FirstRunDraft {
  step: FirstRunChatStep;
  detail?: "permission" | "install" | undefined;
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
  focus?: OnboardingFocus | undefined;
  task: string;
  applied: boolean;
  specialists: FirstRunSpecialist[];
  pages: Partial<Record<FirstRunPage, boolean>>;
  phone?: PhonePlatform | undefined;
  weekly?: { name: string; instruction: string } | undefined;
}

export function firstRunTasks(t: AppTranslate) {
  return [
    {
      focus: "daily",
      matches: /\b(meals?|recipes?|trips?|travel|holidays?|shopping|errands?|everyday)\b/iu,
      label: t("onboarding.chat.daily.label"),
      schedule: t("onboarding.chat.daily.schedule"),
      start: t("onboarding.chat.daily.start"),
      starter: t("onboarding.chat.daily.starter"),
      example: t("onboarding.chat.daily.example"),
    },
    {
      focus: "email",
      matches: /\b(inbox|e-?mails?|repl(?:y|ies)|gmail)\b/iu,
      label: t("onboarding.chat.email.label"),
      schedule: t("onboarding.chat.email.schedule"),
      offer: t("onboarding.chat.email.offer"),
      action: t("onboarding.chat.email.action"),
      confirmation: t("onboarding.chat.email.confirmation"),
      start: t("onboarding.chat.email.start"),
      starter: t("onboarding.chat.email.starter"),
      example: t("onboarding.chat.email.example"),
    },
    {
      focus: "research",
      matches: /\b(research|compar(?:e|ing|ison)|search|sources|study)\b/iu,
      label: t("onboarding.chat.research.label"),
      schedule: t("onboarding.chat.research.schedule"),
      start: t("onboarding.chat.research.start"),
      starter: t("onboarding.chat.research.starter"),
      example: t("onboarding.chat.research.example"),
    },
    {
      focus: "writing",
      matches: /\b(writ(?:e|ing)|edit(?:ing)?|drafts?|documents?|posts?|notes)\b/iu,
      label: t("onboarding.chat.writing.label"),
      schedule: t("onboarding.chat.writing.schedule"),
      offer: t("onboarding.chat.writing.offer"),
      action: t("onboarding.chat.writing.action"),
      confirmation: t("onboarding.chat.writing.confirmation"),
      start: t("onboarding.chat.writing.start"),
      starter: t("onboarding.chat.writing.starter"),
      example: t("onboarding.chat.writing.example"),
    },
    {
      focus: "coding",
      matches: /\b(cod(?:e|ing)|software|programming|bugs?|developers?|development)\b/iu,
      label: t("onboarding.chat.coding.label"),
      schedule: t("onboarding.chat.coding.schedule"),
      start: t("onboarding.chat.coding.start"),
      starter: t("onboarding.chat.coding.starter"),
      example: t("onboarding.chat.coding.example"),
    },
  ] as const;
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
  work: FirstRunPick | undefined,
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
  const tasks = firstRunTasks(t);
  const task = (answer: string) =>
    tasks.find((item) => item.label === answer) ?? tasks.find((item) => item.matches.test(answer));
  const workLabel = pickLabel(tasks, work);
  const selected = task(workLabel);
  const customTask = work && "text" in work ? work.text : "";
  const inboxMissing = selected?.focus === "email" && !available.email;
  const weekly = inboxMissing ? undefined : weeklyFollowUp(t, selected?.focus, customTask);
  const computer = [{ label: t("onboarding.chat.computer.yes") }, { label: t("onboarding.chat.computer.no") }] as const;
  const schedule = {
    page: "schedule",
    label: t("app.rail.schedule"),
    description: available.routines
      ? (!inboxMissing && selected?.schedule) || t("onboarding.chat.tools.schedule")
      : t("routine.calendar.upcoming"),
  } as const;
  const crm = { page: "crm", label: t("app.rail.crm"), description: t("onboarding.chat.tools.crm") } as const;
  const library = {
    page: "library",
    label: t("app.rail.library"),
    description: t("onboarding.chat.tools.library"),
  } as const;
  const suggested =
    selected?.focus === "writing" || selected?.focus === "coding" ? [library, schedule, crm] : [schedule, library, crm];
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
    work: firstRunQuestion("work", t("onboarding.chat.first"), tasks),
    computer: firstRunQuestion("computer", t("onboarding.chat.computer.question"), computer),
    computerAllowed: (answer: string) => answer === computer[0].label,
    tools: firstRunQuestion("tools", t("onboarding.chat.tools.question"), tools, {
      multiSelect: true,
      detail: t("onboarding.chat.tools.detail"),
    }),
    pages: tools,
    weekly,
    topic: weekly ? firstRunQuestion("topic", weekly.question, weekly.options) : undefined,
    customTask,
    notify: firstRunQuestion("notify", t("onboarding.chat.notify.question"), notify),
    notifyAllowed: (answer: string) => answer === notify[0].label,
    phone: firstRunQuestion("phone", t("onboarding.chat.phone.question"), phones),
    phonePlatform: (answer: string) => phones.find((item) => item.label === answer)?.platform,
    level: (answer: string) => levels.find((item) => item.label === answer),
    task,
    selected,
  };
}
