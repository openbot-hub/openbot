import type { AvatarHue, SetupHistoryMatch, SetupHistoryRole, SetupHistorySummary } from "@openbot/contracts/ipc";
import type { AppFormat, AppTextKey, AppTranslate } from "@openbot/i18n";
import { avatarSeedForFace } from "@openbot/ui/bloub-avatar";
import type { OnboardingFocus } from "./first-run-profile";

const octopus = { shape: "poulpe", expression: "neutre", avatarHue: 320 } as const;
const ghost = { shape: "fantome", expression: "surpris", avatarHue: 245 } as const;
const cloud = { shape: "nuage", expression: "attentif", avatarHue: 55 } as const;
const square = { shape: "carre", expression: "curieux", avatarHue: 185 } as const;
const jellyfish = { shape: "meduse", expression: "excite", avatarHue: 30 } as const;
const portraits = [octopus, ghost, cloud, square, jellyfish] as const;

const roles = {
  debug: {
    name: "Patch",
    portrait: octopus,
    copy: "onboarding.history.debug",
    instruction:
      "Reproduce the failure, isolate its cause and suggest the smallest reliable fix. Confirm it with a regression check. Separate evidence from guesses.",
  },
  build: {
    name: "Kit",
    portrait: square,
    copy: "onboarding.history.build",
    instruction:
      "Turn a feature request into a small implementation. Check the existing design and conventions first. Include the main failure cases and verify the result.",
  },
  review: {
    name: "Iris",
    portrait: ghost,
    copy: "onboarding.history.review",
    instruction:
      "Read the change in context. List reproducible problems in order of impact, with a location and a concrete correction for each. Avoid style-only feedback.",
  },
  test: {
    name: "Quinn",
    portrait: square,
    copy: "onboarding.history.test",
    instruction:
      "Check the highest-risk paths first. Include a normal case, a boundary and a recovery path. Use the existing test tools. Report what actually ran.",
  },
  design: {
    name: "Pixel",
    portrait: octopus,
    copy: "onboarding.history.design",
    instruction:
      "Inspect the relevant screens and shared controls. Check spacing, hierarchy, legibility, focus and motion. Verify changes in narrow and wide layouts.",
  },
  ship: {
    name: "Pilot",
    portrait: ghost,
    copy: "onboarding.history.ship",
    instruction:
      "Check a release against its target environment. Identify blockers, deployment steps, verification and rollback. Wait for explicit approval before a release.",
  },
  data: {
    name: "Delta",
    portrait: square,
    copy: "onboarding.history.data",
    instruction:
      "Inspect the data definitions and catch missing or duplicate values. Show the calculation, the main change and its limits. Use a chart when it will help.",
  },
  automate: {
    name: "Loop",
    portrait: octopus,
    copy: "onboarding.history.automate",
    instruction:
      "Find the repetitive steps. Define the trigger, inputs, safe retries and stop condition. Show a dry run before proposing activation.",
  },
  research: {
    name: "Atlas",
    portrait: jellyfish,
    copy: "onboarding.history.research",
    instruction:
      "Compare options against the same criteria. Verify important claims with primary sources, link evidence and state uncertainties before the recommendation.",
  },
  write: {
    name: "Quill",
    portrait: cloud,
    copy: "onboarding.history.write",
    instruction:
      "Turn notes into a draft for the intended reader. Preserve the author's voice and facts. Flag missing information instead of inventing details.",
  },
  inbox: {
    name: "Relay",
    portrait: ghost,
    copy: "onboarding.history.inbox",
    instruction:
      "Group messages by urgency and requested action. Draft concise replies with the next step. Leave drafts for review until the user asks to send them.",
  },
  plan: {
    name: "Milo",
    portrait: octopus,
    copy: "onboarding.history.plan",
    instruction:
      "Separate decisions from open questions. Make an ordered list of tasks, owners, due dates and dependencies. Mark unknowns instead of guessing.",
  },
  language: {
    name: "Lumi",
    portrait: ghost,
    copy: "onboarding.history.language",
    instruction:
      "Adapt meaning, tone and terminology to the target audience. Preserve product names, placeholders and formatting. Flag ambiguous wording.",
  },
  marketing: {
    name: "Nova",
    portrait: cloud,
    copy: "onboarding.history.marketing",
    instruction:
      "Identify the audience and objective. Propose a short campaign with copy and a measurable outcome for each channel. Wait for approval before publishing.",
  },
} as const satisfies Record<
  SetupHistoryRole,
  { name: string; portrait: (typeof portraits)[number]; copy: AppTextKey; instruction: string }
>;

const startingRoles = {
  daily: ["plan", "research", "write"],
  coding: ["build", "debug", "review"],
  writing: ["write", "research", "language"],
  email: ["inbox", "plan", "write"],
  research: ["research", "data", "write"],
  other: ["plan", "research", "write"],
} as const satisfies Record<OnboardingFocus | "other", readonly SetupHistoryRole[]>;

const followUpRole = {
  debug: "test",
  build: "review",
  review: "test",
  test: "debug",
  design: "build",
  ship: "automate",
  data: "research",
  automate: "plan",
  research: "write",
  write: "language",
  inbox: "plan",
  plan: "automate",
  language: "write",
  marketing: "write",
} as const satisfies Record<SetupHistoryRole, SetupHistoryRole>;

const SUGGESTION_COUNT = 3;

export function suggestedSpecialists(
  summary: SetupHistorySummary | null,
  focuses: readonly OnboardingFocus[],
  t: AppTranslate,
  format: AppFormat,
) {
  const found = (summary?.matches ?? []).slice(0, SUGGESTION_COUNT);
  const leads: SetupHistoryRole[] = focuses.map((focus) => startingRoles[focus][0]);
  const goalMissing = leads.length > 0 && !found.some((item) => leads.includes(item.role));
  const history = goalMissing ? found.slice(0, SUGGESTION_COUNT - 1) : found;
  const matches: SetupHistoryMatch[] = [...history];
  const goals = focuses.length ? focuses.map((focus) => startingRoles[focus]) : [startingRoles.other];
  const related = history.map((item) => followUpRole[item.role]);
  for (const role of [...goals.map(([lead]) => lead), ...related, ...goals.flat()]) {
    if (matches.length === SUGGESTION_COUNT) break;
    if (matches.some((item) => item.role === role)) continue;
    const source = history.find((item) => followUpRole[item.role] === role);
    matches.push({ role, count: 0, tools: source?.tools.slice(0, 1) ?? [] });
  }
  const preferred = matches.map(({ role }) => roles[role].portrait);
  const spares = portraits.filter((portrait) => !preferred.includes(portrait));
  return matches.map(({ role, count, tools }, index) => {
    const { name, portrait, copy, instruction } = roles[role];
    const face = preferred.indexOf(portrait) === index ? portrait : (spares.shift() ?? portrait);
    const intro = t(copy);
    const specialist = {
      name,
      avatarHue: face.avatarHue,
      avatarSeed: avatarSeedForFace(`setup-${role}`, face),
      description: tools.length ? t("onboarding.history.label", { name: format.list(tools), detail: intro }) : intro,
      intro,
      instruction: tools.length
        ? `${instruction}\nAdapt examples and checks to ${tools.join(" and ")} when relevant. Do not assume access to these tools.`
        : instruction,
    };
    return {
      role,
      count,
      specialist,
      label: tools.length ? t("onboarding.history.label", { name, detail: format.list(tools) }) : name,
      description: intro,
    };
  });
}

export interface FirstRunSpecialist {
  name: string;
  avatarHue: AvatarHue;
  avatarSeed: string;
  description: string;
  intro: string;
  instruction?: string;
}

export function isSuggestedSpecialist(name: string, seed: string) {
  const role = Object.entries(roles).find(([, profile]) => profile.name === name)?.[0];
  if (!role) return false;
  const id = `setup-${role}`;
  return seed === id || (seed.startsWith(`${id}:`) && portraits.some((face) => avatarSeedForFace(id, face) === seed));
}
