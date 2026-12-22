import { INPUT_LIMITS } from "@openbot/contracts/input-limits";
import type { AppTranslate } from "@openbot/i18n";
import type { FirstRunAnswers, OnboardingFocus } from "./first-run-profile";

export function weeklyTopics(t: AppTranslate, focus: OnboardingFocus) {
  switch (focus) {
    case "daily":
      return {
        question: t("onboarding.chat.daily.weekly"),
        schedule: t("onboarding.chat.daily.schedule"),
        topics: [t("onboarding.chat.daily.week"), t("onboarding.chat.daily.meals"), t("onboarding.chat.daily.weekend")],
        instruction: (topic: string) => t("onboarding.chat.daily.instruction", { topic }),
      };
    case "research":
      return {
        question: t("onboarding.chat.research.weekly"),
        schedule: t("onboarding.chat.research.schedule"),
        topics: [
          t("onboarding.chat.research.deals"),
          t("onboarding.chat.research.products"),
          t("onboarding.chat.research.news"),
        ],
        instruction: (topic: string) => t("onboarding.chat.research.instruction", { topic }),
      };
    case "email":
      return {
        question: t("onboarding.chat.email.weekly"),
        schedule: t("onboarding.chat.email.schedule"),
        topics: [
          t("onboarding.chat.email.unread"),
          t("onboarding.chat.email.replies"),
          t("onboarding.chat.email.deadlines"),
        ],
        instruction: (topic: string) => t("onboarding.chat.email.instruction", { topic }),
      };
    case "writing":
      return {
        question: t("onboarding.chat.writing.weekly"),
        schedule: t("onboarding.chat.writing.schedule"),
        topics: [
          t("onboarding.chat.writing.family"),
          t("onboarding.chat.writing.post"),
          t("onboarding.chat.writing.summary"),
        ],
        instruction: (topic: string) => t("onboarding.chat.writing.instruction", { topic }),
      };
    case "coding":
      return {
        question: t("onboarding.chat.coding.weekly"),
        schedule: t("onboarding.chat.coding.schedule"),
        topics: [
          t("onboarding.chat.coding.changes"),
          t("onboarding.chat.coding.reviews"),
          t("onboarding.chat.coding.bugs"),
        ],
        instruction: (topic: string) => t("onboarding.chat.coding.instruction", { topic }),
      };
  }
}

const TOPIC_COUNT = 3;

function weeklyName(text: string) {
  const line = text.replace(/\s+/gu, " ").trim();
  if (line.length <= INPUT_LIMITS.routineName) return line;
  const start = line.slice(0, INPUT_LIMITS.routineName - 1).replace(/\p{Surrogate}$/u, "");
  const space = start.lastIndexOf(" ");
  return `${space > 0 ? start.slice(0, space) : start}…`;
}

export function weeklyFollowUp(t: AppTranslate, focuses: readonly OnboardingFocus[], customTask: string) {
  const [first] = focuses;
  if (!first && !customTask) return undefined;
  const own = customTask
    ? [{ label: weeklyName(customTask), focus: undefined, index: 0, instruction: () => customTask }]
    : [];
  const areas = focuses.map((focus) => ({ focus, ...weeklyTopics(t, focus) }));
  const suggested = Array.from({ length: TOPIC_COUNT }, (_, index) =>
    areas.flatMap(({ focus, topics, instruction }) => {
      const label = topics[index];
      return label ? [{ label, focus, index, instruction }] : [];
    }),
  )
    .flat()
    .filter(({ label }) => label !== own[0]?.label);
  const topics = [...own, ...suggested].slice(0, TOPIC_COUNT);
  const skip = t("onboarding.chat.weekly.skip");
  const find = (label: string) => topics.find((topic) => topic.label === label);
  return {
    question:
      first && areas.length === 1 && !customTask
        ? weeklyTopics(t, first).question
        : t("onboarding.chat.weekly.question"),
    skip,
    options: [...topics.map(({ label }) => ({ label })), { label: skip }],
    find,
    task: (label: string) => {
      const topic = find(label) ?? (first ? { focus: first, ...weeklyTopics(t, first) } : undefined);
      return { instruction: topic?.instruction(label) ?? label, focus: topic?.focus };
    },
  };
}

export function weeklySuggestion(
  followUp: ReturnType<typeof weeklyFollowUp>,
  topic: string,
): FirstRunAnswers["weekly"] {
  if (!followUp || !topic || topic === followUp.skip) return;
  return { name: weeklyName(topic), ...followUp.task(topic) };
}
