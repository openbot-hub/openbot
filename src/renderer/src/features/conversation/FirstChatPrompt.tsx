import { CRM_CAPABILITY } from "@openbot/contracts/team-protocol/crm-v1";
import { MAIN_THREAD_ID } from "@openbot/ui/features/conversation/threads/thread-types";
import { useText } from "@openbot/ui/text";
import { createMemo, createSignal, Loading, onSettled, Show } from "solid-js";
import { serverHasEmail } from "../email/email-access";
import { firstRunGoals, firstRunQuestion, goalFocuses } from "../onboarding/first-run-profile";
import { type FirstChat, useSetup } from "../onboarding/onboarding-context";
import { serverCanAdminister, serverRoleCanAdminister } from "../servers/server-capabilities";
import { useSettings } from "../settings/settings-context";
import { useUsage } from "../usage/usage-context";
import { useWindowPage } from "../window/window-page-context";
import { QuestionPromptBubble } from "./conversation-cards";
import { useConversationViewScope } from "./conversation-scope";

const GREETING_WAIT_MS = 8_000;
const MAX_ACTIONS = 4;

type FirstChatChoice = { label: string; description?: string } & (
  | { draft: string }
  | { run: (source: HTMLElement | null) => void }
);

function sameChat(current: FirstChat | undefined, target: FirstChat): boolean {
  return (
    current?.action === target.action &&
    current.serverId === target.serverId &&
    current.accountId === target.accountId &&
    current.agentId === target.agentId
  );
}

function draft(label: string, task?: string): FirstChatChoice {
  return { label, draft: task && task !== label ? [label, task].join("\n\n") : label };
}

export function FirstChatPrompt(props: { target: FirstChat }) {
  const { t } = useText();
  const setup = useSetup();
  const settings = useSettings();
  const usage = useUsage();
  const pages = useWindowPage();
  const view = useConversationViewScope();
  const reviewOnly = () => props.target.reviewOnly === true;
  const [greetingLate, setGreetingLate] = createSignal(false);
  onSettled(() => {
    const timer = setTimeout(() => setGreetingLate(true), GREETING_WAIT_MS);
    return () => clearTimeout(timer);
  });
  const greeted = () =>
    greetingLate() || (view.props.queue?.agentId === props.target.agentId && !view.props.queue.welcome);
  const visible = () =>
    greeted() &&
    (!reviewOnly() || (!view.props.activeTurnId && choices().length > 0)) &&
    !view.composerHasContent() &&
    !view.currentDraft().replyToMessageId &&
    !view.editingDeliveryId() &&
    !view.submitting() &&
    !view.attachmentBusy() &&
    view.voicePhase() === "idle" &&
    !view.voiceConversationOpen();

  const choices = createMemo((): FirstChatChoice[] => {
    const target = props.target;
    if (target.action !== "start") {
      const resume: FirstChatChoice = {
        label: t("onboarding.chat.resume"),
        run: () => setup.setFirstChat({ ...target, action: "resuming" }),
      };
      if (target.reviewOnly) return [resume];
      const answered = target.draft;
      const tasks = [
        ...(answered?.task ? [draft(answered.task)] : []),
        ...firstRunGoals(t)
          .filter(({ id }) => answered?.goals.includes(id))
          .map(({ starter }) => draft(starter)),
      ].slice(0, MAX_ACTIONS - 2);
      return [
        ...tasks,
        draft(t("onboarding.chat.tour")),
        ...(tasks.length ? [] : [draft(t("onboarding.chat.day"))]),
        resume,
      ];
    }

    const { task, experience, offer, pages: pinned, phone } = target.answers;
    const chosen = firstRunGoals(t).filter(({ id }) => target.answers.goals.includes(id));
    const several = chosen.length + (task ? 1 : 0) > 1;
    const canSchedule =
      serverRoleCanAdminister(view.props.server) && (!view.props.runtime || view.props.runtime.routines);
    const weekly = canSchedule && pinned.schedule ? target.answers.weekly : undefined;
    const review: FirstChatChoice[] = weekly
      ? [
          {
            label: t("onboarding.chat.weekly.review", { name: weekly.name }),
            run: () =>
              view.openRoutineSettings({
                name: weekly.name,
                instruction: weekly.instruction,
                schedule: { kind: "weekly", weekday: 1, time: "09:00" },
                onCreated: () => {
                  const latest = setup.firstChat();
                  if (latest?.action !== "start" || !sameChat(latest, target)) return;
                  setup.setFirstChat(
                    latest.reviewOnly ? undefined : { ...latest, answers: { ...latest.answers, weekly: undefined } },
                  );
                },
              }),
          },
        ]
      : [];
    if (target.reviewOnly) return review;
    const priority: FirstChatChoice[] = [];
    const options: FirstChatChoice[] = [];
    const specialists: FirstChatChoice[] = [];
    for (const id of target.specialistIds) {
      const specialist = view.props.agents.find((agent) => agent.id === id);
      if (!specialist) continue;
      const profile = target.answers.specialists.find((item) => item.name === specialist.name);
      specialists.push({
        label: t("agent.dock.chatWith", { name: specialist.name }),
        ...(profile ? { description: profile.intro } : {}),
        run: () => view.props.onSelectAgent(specialist.id, MAIN_THREAD_ID),
      });
    }
    const inbox: FirstChatChoice[] = [];
    if (
      goalFocuses(target.answers.goals, task).includes("email") &&
      serverHasEmail(view.props.server) &&
      usage.emailEnabled()
    ) {
      inbox.push({
        label: t("agent.dock.openPage", { title: t("app.rail.email") }),
        description: t("onboarding.chat.email.connect"),
        run: pages.openEmail,
      });
    }
    if (offer === "dictation" && view.agentReady()) {
      priority.push({
        label: t("onboarding.chat.dictate"),
        run: () => void view.startVoiceRecording(),
      });
    }

    const goal = several ? undefined : chosen[0];
    const starter = goal ? draft(goal.starter) : draft(t("onboarding.chat.planTask"), task);
    const example = goal ? draft(goal.example) : draft(t("onboarding.chat.followUp"), task);
    const showExample = !task && experience === "new";
    const tryOnce = weekly && weekly.instruction !== task && weekly.focus !== "email";
    if (tryOnce) priority.push({ label: t("onboarding.chat.weekly.once"), draft: weekly.instruction });
    else if (!several && (!weekly || !task)) options.push(showExample ? example : starter);
    if (pinned.library && view.agentReady()) {
      options.push({ label: t("composer.add.files"), run: view.openAttachmentPicker });
    } else if (pinned.crm && serverCanAdminister(view.props.server, CRM_CAPABILITY) && usage.crmEnabled()) {
      options.push({
        label: t("agent.dock.openPage", { title: t("app.rail.crm") }),
        run: pages.openCrm,
      });
    } else if (pinned.schedule && !weekly) {
      options.push({
        label: t("agent.dock.openPage", { title: t("app.rail.schedule") }),
        run: pages.openSchedule,
      });
    }
    if (!several && !weekly) options.push(showExample ? starter : example);
    let install: FirstChatChoice | undefined;
    if (phone) {
      const platform = phone === "ios" ? t("sidebar.mobileApp.iphone") : t("sidebar.mobileApp.android");
      install = {
        label: t("onboarding.chat.phone.install", { platform }),
        run: (source) => settings.openMobileInstall(phone, source),
      };
    }
    if (
      task &&
      task !== install?.label &&
      ![...inbox, ...priority, ...specialists, ...options].some((choice) => choice.label === task)
    )
      priority.unshift(draft(task));
    const actions = [...inbox, ...review, ...priority];
    const covered = [...(inbox.length ? ["email"] : []), ...(tryOnce && weekly.focus ? [weekly.focus] : [])];
    const [firstGoal, ...otherGoals] = several
      ? chosen.filter(({ focus }) => !covered.includes(focus)).map((item) => draft(item.starter))
      : [];
    const [firstSpecialist, ...otherSpecialists] = specialists;
    const next = [firstGoal, firstSpecialist, ...otherGoals, ...otherSpecialists].filter((item) => item !== undefined);
    actions.push(...next.slice(0, Math.max(0, MAX_ACTIONS - actions.length)));
    if (actions.length < 3) actions.push(...options.slice(0, 3 - actions.length));
    if (install) actions.push(install);
    return actions;
  });

  const questions = createMemo(() => {
    return firstRunQuestion("first", title(), choices());
  });

  function title() {
    if (reviewOnly())
      return props.target.action === "start" ? t("onboarding.chat.weekly.pending") : t("onboarding.chat.unfinished");
    const name = props.target.action === "start" ? props.target.answers.name : props.target.draft?.name.trim();
    return name ? t("onboarding.chat.nextNamed", { name }) : t("onboarding.chat.first");
  }

  function optionHint(label: string) {
    const choice = choices().find((item) => item.label === label);
    return choice && "draft" in choice ? t("onboarding.chat.draftHint") : undefined;
  }

  async function answer(answers: Record<string, string[]>) {
    if (!visible()) return false;
    const label = answers.first?.[0];
    if (label) {
      const choice = choices().find((item) => item.label === label);
      if (!choice) return false;
      if ("run" in choice) {
        const source = document.activeElement;
        choice.run(source instanceof HTMLElement ? source : null);
        return true;
      }
      view.updateCurrentDraft({ text: choice.draft });
    } else {
      setup.setFirstChat(undefined);
    }
    view.setComposerFocusRequest((request) => request + 1);
    return true;
  }

  return (
    <Show when={visible()}>
      <Loading>
        <div class="first-chat-prompt">
          <QuestionPromptBubble
            questions={questions()}
            allowCustomAnswer={false}
            elementRef={view.setRequiredInteractionElement}
            optionHint={optionHint}
            plainText
            resetOnSubmit
            onSubmit={answer}
            onOpenLink={(url) => void view.openExternalMessageUrl(url)}
          />
        </div>
      </Loading>
    </Show>
  );
}
