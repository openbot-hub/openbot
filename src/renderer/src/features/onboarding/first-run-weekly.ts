import { INPUT_LIMITS } from "@openbot/contracts/input-limits";
import type { AppTranslate } from "@openbot/i18n";
import type { FirstRunAnswers, OnboardingFocus } from "./first-run-profile";

function weeklyTopics(t: AppTranslate, focus: OnboardingFocus) {
  switch (focus) {
    case "daily":
      return {
        question: t("onboarding.chat.daily.weekly"),
        topics: [t("onboarding.chat.daily.week"), t("onboarding.chat.daily.meals"), t("onboarding.chat.daily.weekend")],
        instruction: (topic: string) => t("onboarding.chat.daily.instruction", { topic }),
      };
    case "research":
      return {
        question: t("onboarding.chat.research.weekly"),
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
        topics: [
          t("onboarding.chat.coding.changes"),
          t("onboarding.chat.coding.reviews"),
          t("onboarding.chat.coding.bugs"),
        ],
        instruction: (topic: string) => t("onboarding.chat.coding.instruction", { topic }),
      };
  }
}

export function weeklyFollowUp(t: AppTranslate, focus: OnboardingFocus | undefined, customTask: string) {
  if (!focus || customTask) return undefined;
  const { question, topics, instruction } = weeklyTopics(t, focus);
  const skip = t("onboarding.chat.weekly.skip");
  return { question, skip, instruction, options: [...topics, skip].map((label) => ({ label })) };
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
  return { name, instruction: followUp ? followUp.instruction(topic) : customTask };
}
