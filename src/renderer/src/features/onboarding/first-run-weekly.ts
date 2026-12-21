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
          t("onboarding.chat.research.news"),
          t("onboarding.chat.research.competitors"),
          t("onboarding.chat.research.trends"),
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
          t("onboarding.chat.writing.update"),
          t("onboarding.chat.writing.newsletter"),
          t("onboarding.chat.writing.meetings"),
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

export function weeklyFollowUp(t: AppTranslate, focuses: readonly OnboardingFocus[], customTask: string) {
  const [first] = focuses;
  if (!first || customTask) return undefined;
  const areas = focuses.map((focus) => ({ focus, ...weeklyTopics(t, focus) }));
  const topics = Array.from({ length: TOPIC_COUNT }, (_, index) =>
    areas.flatMap(({ focus, topics, instruction }) => {
      const label = topics[index];
      return label ? [{ label, focus, index, instruction }] : [];
    }),
  )
    .flat()
    .slice(0, TOPIC_COUNT);
  const skip = t("onboarding.chat.weekly.skip");
  const find = (label: string) => topics.find((topic) => topic.label === label);
  return {
    question: areas.length === 1 ? weeklyTopics(t, first).question : t("onboarding.chat.weekly.question"),
    skip,
    options: [...topics.map(({ label }) => ({ label })), { label: skip }],
    find,
    task: (label: string) => {
      const { focus, instruction } = find(label) ?? { focus: first, ...weeklyTopics(t, first) };
      return { instruction: instruction(label), inbox: focus === "email" };
    },
  };
}

export function weeklySuggestion(
  t: AppTranslate,
  followUp: ReturnType<typeof weeklyFollowUp>,
  customTask: string,
  topic: string,
): FirstRunAnswers["weekly"] {
  if (followUp && (!topic || topic === followUp.skip)) return;
  const subject = customTask || topic;
  if (!subject) return;
  const name = subject.length <= INPUT_LIMITS.routineName ? subject : t("onboarding.chat.weekly.name");
  return { name, ...(followUp ? followUp.task(topic) : { instruction: customTask, inbox: false }) };
}
