import { OPENBOT_MARK } from "@norbert_bodziony/bloub/openbot/appearance";
import { PlatformLogo, ProviderLogo } from "@openbot/brand";
import { INPUT_LIMITS } from "@openbot/contracts/input-limits";
import type { AgentProviderId } from "@openbot/contracts/ipc";
import {
  ArrowLeft,
  ArrowRight,
  Bell,
  BellOff,
  Bot,
  Bubble,
  BubbleContent,
  BubbleGroup,
  Bug,
  Button,
  CalendarClock,
  CalendarDays,
  Check,
  Clock3,
  ErrorReference,
  FileText,
  FolderOpen,
  Gift,
  GitCommitHorizontal,
  GitPullRequest,
  Globe2,
  Inbox,
  Input,
  ListChecks,
  Mail,
  MessageCircle,
  Mic,
  MousePointer2,
  Pencil,
  PencilLine,
  Progress,
  Reply,
  Search,
  Send,
  Sparkles,
  Spinner,
  Store,
  Sun,
  Tag,
  UsersRound,
} from "@openbot/ui";
import { createScrollFades } from "@openbot/ui/components/createScrollFades";
import { QuestionPromptBubble } from "@openbot/ui/components/QuestionPromptBubble";
import { TypingDots } from "@openbot/ui/components/TypingDots";
import type { MobileConnectActions } from "@openbot/ui/features/settings/stores/mobile-connect-store";
import { useText } from "@openbot/ui/text";
import { prefersReducedMotion } from "@openbot/ui/utils";
import type { JSX } from "@solidjs/web";
import {
  createEffect,
  createMemo,
  createSignal,
  createStore,
  deep,
  onCleanup,
  onSettled,
  Show,
  untrack,
} from "solid-js";
import { ComputerUseSetup } from "../computer-use/ComputerUseSetup";
import { createFirstRunPhone, FirstRunPhone } from "./FirstRunPhone";
import { FirstRunProgress } from "./FirstRunProgress";
import { FirstRunScene } from "./FirstRunScene";
import { createFirstRunSuggestions } from "./FirstRunSuggestions";
import { GUIDE_NAME } from "./first-run-agents";
import {
  type FirstRunAnswers,
  type FirstRunChatStep,
  type FirstRunDraft,
  type FirstRunPick,
  type FirstRunPlan,
  firstRunGoals,
  firstRunQuestion,
  firstRunQuestions,
  goalFocuses,
  goalLabels,
  isSetupStarted,
  type PickStep,
  pickLabel,
  type SetupOffer,
  type SetupQuestion,
  setupQuestions,
} from "./first-run-profile";
import { firstRunTransition } from "./first-run-transition";
import { createFirstRunVoice } from "./first-run-voice";
import { weeklySuggestion } from "./first-run-weekly";
import { onboardingPort } from "./onboarding-port";

export interface FirstRunChatPlan {
  connected: boolean;
  choosing: boolean;
  provider: string;
  consent: () => JSX.Element;
  card: () => JSX.Element;
  actions?: () => JSX.Element;
  downloading: boolean;
  progress: number | null;
  onChoose: (choice: FirstRunPlan, continued: boolean) => void;
}

const TYPING_MS = 360;

interface FirstRunChatProps {
  initialName: string;
  historyProvider?: AgentProviderId | null | undefined;
  computer?: boolean;
  plan?: FirstRunChatPlan;
  onNotifications?: (allowed: boolean) => void;
  mobileConnect: MobileConnectActions;
  emailAvailable: boolean;
  routinesAvailable: boolean;
  crmAvailable: boolean;
  saveStatus?: string | undefined;
  busy: boolean;
  hidden?: boolean;
  error: string;
  reference: string | null;
  onClearError?: () => void;
  onStep?: (step: FirstRunChatStep) => void;
  draft?: FirstRunDraft | undefined;
  onDraft?: ((draft: FirstRunDraft) => void) | undefined;
  onBack: () => void;
  onFinish: (answers?: FirstRunAnswers) => void;
}

interface ChatState extends FirstRunDraft {
  typing: boolean;
}

type SavedPlace = Pick<FirstRunDraft, "step" | "detail">;

function savedPlace(draft: FirstRunDraft | undefined): SavedPlace | undefined {
  return isSetupStarted(draft) ? { step: draft.step, detail: draft.detail } : undefined;
}

function continuedPlace(place: SavedPlace | undefined, shown: { computer: boolean; notify: boolean }): SavedPlace {
  if (!place) return { step: "work" };
  if (place.step === "agents" || place.step === "done") return { step: "agents" };
  if (place.step === "computer" && !shown.computer) return { step: "tools" };
  if (place.step === "notify" && !shown.notify) return { step: "phone" };
  return place;
}

function SetupDownload(props: { progress: number | null }) {
  const { t, format } = useText();
  const percent = () => (props.progress === null ? null : Math.min(100, Math.max(0, props.progress)));
  return (
    <div class="setup-download">
      <Spinner size="sm" />
      <span role="status">{t("onboarding.launch.downloading")}</span>
      <Show when={percent()}>{(value) => <strong>{format.percent(value() / 100)}</strong>}</Show>
    </div>
  );
}

function SetupReply(props: { text: string; user?: boolean; typing?: boolean }) {
  const variant = () => (props.user ? "default" : "muted");
  const align = () => (props.user ? "end" : "start");
  const style = () =>
    props.user
      ? {
          "--openbot-surface-light": OPENBOT_MARK.color,
          "--openbot-text-on-light": "var(--openbot-paper-text)",
        }
      : undefined;
  return (
    <Bubble
      variant={variant()}
      align={align()}
      style={style()}
      class={props.typing !== undefined ? "setup-reply" : undefined}
      aria-hidden={props.typing ? "true" : undefined}
    >
      <BubbleContent class="message-copy">
        <Show when={props.typing}>
          <TypingDots class="setup-typing-dots" />
        </Show>
        <bdi>{props.text}</bdi>
      </BubbleContent>
    </Bubble>
  );
}

export function FirstRunChat(props: FirstRunChatProps) {
  const { t, format } = useText();
  const saved = untrack(() => props.draft);
  let continueAt = savedPlace(saved);
  const placeAfterPlan = () => {
    const place = continuedPlace(continueAt, {
      computer: props.computer === true,
      notify: props.onNotifications !== undefined,
    });
    continueAt = undefined;
    return place;
  };
  const [state, setState] = createStore<ChatState>({
    ...untrack((): SavedPlace => (props.plan ? { step: "plan" } : placeAfterPlan())),
    goals: [...(saved?.goals ?? [])],
    task: saved?.task ?? "",
    picks: { ...saved?.picks },
    pages: [...(saved?.pages ?? [])],
    name: saved?.name || untrack(() => props.initialName),
    connectedPhone: saved?.connectedPhone ?? "",
    applied: saved?.applied ?? false,
    typing: false,
  });
  const interview = createMemo(() =>
    firstRunQuestions(
      t,
      { goals: state.goals, task: state.task },
      {
        crm: props.crmAvailable,
        email: props.emailAvailable,
        routines: props.routinesAvailable,
      },
    ),
  );
  const goals = createMemo(() => firstRunGoals(t));
  const workQuestion = createMemo(() =>
    firstRunQuestion("work", t("onboarding.chat.work.question"), goals(), { multiSelect: true }),
  );
  const pick = (step: PickStep) => pickLabel(interview()[step]?.[0]?.options ?? [], state.picks[step]);
  const chosenPages = () => interview().pages.filter(({ page }) => state.pages.includes(page));
  const pageLabels = () => chosenPages().map(({ label }) => label);
  const wantsSchedule = () => props.routinesAvailable && state.pages.includes("schedule");
  const weekly = () => (wantsSchedule() ? weeklySuggestion(interview().weekly, pick("topic")) : undefined);
  const focuses = () => interview().focuses;
  const connected = () => state.step === "connect" && props.plan?.connected;
  const planChoice = () => interview().planChoice(pick("plan"));
  const historyProvider = createMemo((previous: AgentProviderId | null | undefined) => {
    if (props.plan && planChoice() === "free") return null;
    return connected() || state.step === "work" || previous === undefined ? (props.historyProvider ?? null) : previous;
  });
  const suggestions = createFirstRunSuggestions(
    historyProvider,
    focuses,
    () => state.step === "agents" && !state.typing && !props.hidden,
  );
  const [answerPending, setAnswerPending] = createSignal(false);
  const offerable = (): SetupOffer | undefined => {
    if (focuses().includes("email") && props.emailAvailable) return "email";
    return focuses().includes("writing") ? "dictation" : undefined;
  };
  const writing = () => offerable() === "dictation";
  const voice = createFirstRunVoice(writing);
  const phone = createFirstRunPhone(() => props.mobileConnect, finishPhone);
  const applying = () => writing() && voice.state.downloading;
  const applied = () => (writing() ? voice.ready() : state.applied);
  const pressed = () => (writing() ? undefined : applied() ? "true" : "false");
  const pendingVoice = () => writing() && voice.state.status?.phase === "downloading";
  const downloadSize = () => {
    const bytes = writing() && voice.bytes();
    return bytes ? ` (${format.fileSize(bytes)})` : "";
  };
  const busy = () => props.busy || applying();
  const skipDisabled = () => busy() || answerPending();
  const offer = createMemo(() => {
    const kind = offerable();
    if (kind === "email")
      return {
        kind,
        text: t("onboarding.chat.email.offer"),
        action: t("onboarding.chat.email.action"),
        confirmation: t("onboarding.chat.email.confirmation"),
      };
    if (kind === "dictation" && voice.bytes() && !pendingVoice())
      return {
        kind,
        text: t("onboarding.chat.writing.offer"),
        action: t("onboarding.chat.writing.action"),
        confirmation: t("onboarding.chat.writing.confirmation"),
      };
  });
  const readyMessage = () => {
    if (writing() && voice.ready()) return t("onboarding.chat.writing.confirmation");
    if (suggestions.selected().length && !offer()) return t("onboarding.history.add", { names: suggestions.names() });
    if (state.applied) return offer()?.confirmation ?? t("onboarding.chat.ready");
    return offer()?.text ?? t("onboarding.chat.ready");
  };
  const phoneSetup = () => state.detail === "install" && interview().phonePlatform(pick("phone"));
  const permissionsShown = () => state.detail === "permission";
  const questions = () => {
    const current = state.step;
    if (props.hidden || state.detail || current === "name" || current === "connect" || current === "done") return;
    if (current === "agents") return suggestions.questions();
    if (current === "work") return workQuestion();
    return interview()[current];
  };
  const initialPicks = (): Record<string, string[]> | undefined => {
    const step = state.step;
    if (step === "work") return { work: goalLabels(t, { goals: state.goals, task: "" }) };
    if (step === "tools") return { tools: pageLabels() };
    if (step === "agents") return { agents: suggestions.selected().map((item) => item.label) };
    if (step === "connect" || step === "done" || step === "name") return;
    const saved = state.picks[step];
    return saved && "index" in saved ? { [step]: [pick(step)] } : undefined;
  };
  const unfinished = new Map<string, string>();
  function rememberDraft(id: string | undefined, values: Record<string, string> | undefined) {
    if (!id) return;
    const value = values?.[id];
    if (value) unfinished.set(id, value);
    else unfinished.delete(id);
  }
  const drafts = () => {
    const step = state.step;
    if (step !== "plan" && step !== "work" && step !== "topic") return;
    const saved = step === "work" ? { text: state.task } : state.picks[step];
    const text = unfinished.get(step) ?? (saved && "text" in saved ? saved.text : undefined);
    return text ? { [step]: text } : undefined;
  };
  const submitLabel = () => {
    if (state.step === "agents")
      return suggestions.selected().length ? t("common.continue") : t("prompt.question.skip");
    if (state.step === "work" || state.step === "tools") return t("common.continue");
  };
  const customPlaceholder = () => {
    if (state.step === "plan") return t("onboarding.chat.plans.other");
    if (state.step === "work") return t("onboarding.chat.work.other");
    if (state.step === "topic") return t("prompt.question.somethingElse");
    return undefined;
  };
  const name = () => state.name.trim();
  const firstStep = () => (props.plan ? "plan" : "work");
  const allSteps = createMemo(() => {
    const steps: SetupQuestion[] = setupQuestions.slice(setupQuestions.indexOf(firstStep()));
    if (props.computer) steps.push("computer");
    steps.push("tools");
    if ((wantsSchedule() || state.step === "topic") && interview().weekly) steps.push("topic");
    if (props.onNotifications) steps.push("notify");
    steps.push("phone");
    steps.push("agents");
    return steps;
  });
  const step = () => {
    if (state.step === "done") return allSteps().length;
    return allSteps().indexOf(state.step === "connect" ? "plan" : state.step);
  };
  const adjacent = (direction: 1 | -1) => {
    const index = step() + direction;
    const question = allSteps()[index];
    return question === "phone" && state.connectedPhone ? allSteps()[index + direction] : question;
  };
  const nextStep = () => adjacent(1) ?? "done";
  const sceneStep = () => (permissionsShown() ? "permission" : state.step);
  const freeLabel = () => interview().plan[0]?.options?.at(-1)?.label ?? "";
  const optionIcon = (label: string): JSX.Element => {
    if (state.step === "agents") return suggestions.icon(label);
    if (state.step === "plan") {
      const choice = interview().planChoice(label);
      if (choice === "codex" || choice === "claude" || choice === "antigravity")
        return <ProviderLogo provider={choice} />;
      return <Gift />;
    }
    if (state.step === "computer") return interview().computerAllowed(label) ? <MousePointer2 /> : <Clock3 />;
    if (state.step === "tools") {
      const page = interview().pages.find((item) => item.label === label)?.page;
      if (page === "schedule") return <CalendarClock />;
      return page === "crm" ? <UsersRound /> : <FolderOpen />;
    }
    if (state.step === "topic") {
      const weekly = interview().weekly;
      if (label === weekly?.skip) return <Clock3 />;
      const topic = weekly?.find(label);
      const index = topic?.index;
      switch (topic?.focus) {
        case "daily":
          return index === 0 ? <CalendarDays /> : index === 1 ? <ListChecks /> : <Sun />;
        case "email":
          return index === 0 ? <Inbox /> : index === 1 ? <Reply /> : <CalendarDays />;
        case "writing":
          return index === 0 ? <UsersRound /> : index === 1 ? <Send /> : <FileText />;
        case "coding":
          return index === 0 ? <GitCommitHorizontal /> : index === 1 ? <GitPullRequest /> : <Bug />;
        case "research":
          return index === 0 ? <Tag /> : index === 1 ? <Store /> : <Globe2 />;
      }
    }
    if (state.step === "notify") return interview().notifyAllowed(label) ? <Bell /> : <BellOff />;
    if (state.step === "phone") {
      const platform = interview().phonePlatform(label);
      return platform ? <PlatformLogo platform={platform} /> : <Clock3 />;
    }
    if (state.step === "experience") {
      const level = interview().level(label)?.level;
      if (level === "new") return <Sparkles />;
      if (level === "expert") return <Bot />;
      return <MessageCircle />;
    }
    switch (goals().find((goal) => goal.label === label)?.id) {
      case "week":
        return <CalendarDays />;
      case "inbox":
        return <Mail />;
      case "shopping":
        return <Search />;
      default:
        return <PencilLine />;
    }
  };
  const downloadShown = () => Boolean(props.plan?.downloading) && planChoice() === "free" && state.step !== "done";
  const planReply = () => {
    if (planChoice() === "free") return t("onboarding.chat.free");
    if (state.step === "connect") {
      if (planChoice() === "other") return t("onboarding.chat.connectUnknown");
      return props.plan?.choosing || !props.plan?.provider
        ? t("onboarding.chat.connectOther")
        : t("onboarding.chat.connect", { provider: props.plan.provider });
    }
    return t("onboarding.chat.connected", { provider: props.plan?.provider ?? "" });
  };
  const reply = (previous: Exclude<SetupQuestion, "name" | "agents">): string => {
    switch (previous) {
      case "plan":
        return planReply();
      case "experience":
        return interview().level(pick("experience"))?.guidance ?? t("onboarding.chat.guidance.familiar");
      case "computer":
        return permissionsShown() ? t("onboarding.chat.computer.setup") : t("onboarding.chat.computer.settings");
      case "work":
        return t("onboarding.chat.work.reply");
      case "tools":
        return chosenPages().length ? t("onboarding.chat.tools.reply") : t("onboarding.chat.tools.later");
      case "topic":
        return weekly() ? t("onboarding.chat.weekly.reply") : t("onboarding.chat.weekly.later");
      case "notify":
        return interview().notifyAllowed(pick("notify"))
          ? t("onboarding.chat.notify.sent")
          : t("onboarding.chat.notify.quiet");
      case "phone":
        if (state.connectedPhone) return t("settings.mobileConnect.qr.connected", { name: state.connectedPhone });
        return interview().phonePlatform(pick("phone"))
          ? t("onboarding.chat.phone.later")
          : t("onboarding.chat.phone.skipped");
    }
  };
  const previousStep = createMemo((): SetupQuestion | undefined => {
    if (state.step === "connect") return "plan";
    if (permissionsShown()) return "computer";
    if (phoneSetup()) return "phone";
    return allSteps()[step() - 1];
  });
  const history = createMemo(() => {
    const previous = previousStep();
    if (!previous) return;
    if (previous === "name")
      return name()
        ? {
            question: t("onboarding.chat.name"),
            answer: name(),
            reply: t("onboarding.chat.greet", { name: name() }),
          }
        : undefined;
    if (previous === "agents")
      return {
        question: suggestions.title(),
        answer: suggestions.names() || t("onboarding.history.none"),
        reply: undefined,
      };
    if (previous === "work")
      return {
        question: t("onboarding.chat.work.question"),
        answer: goalLabels(t, state).join(" · ") || t("onboarding.chat.tools.none"),
        reply: reply(previous),
      };
    const question = interview()[previous]?.[0]?.question;
    if (!question) return;
    const answer = previous === "tools" ? format.list(pageLabels()) || t("onboarding.chat.tools.none") : pick(previous);
    return { question, answer, reply: phoneSetup() ? undefined : reply(previous) };
  });
  const companions = () => suggestions.selected().length > 0 || (props.crmAvailable && state.pages.includes("crm"));
  const error = () => props.error || (state.step === "done" && writing() ? voice.state.error : "");
  const progress = () => voice.state.status?.progress ?? 0;
  const fades = createScrollFades();
  onCleanup(fades.stop);
  let thread!: HTMLDivElement;

  createEffect(
    () => state.step,
    (current) => {
      untrack(() => props.onStep?.(current));
    },
  );

  createEffect(
    () => {
      const { typing: _typing, ...draft } = deep(state);
      return draft;
    },
    (draft) => {
      const place = draft.step === "plan" || draft.step === "connect" ? continueAt : undefined;
      untrack(() => props.onDraft?.(place ? { ...draft, ...place } : draft));
    },
  );

  function advance(draft: ChatState, step: FirstRunChatStep) {
    draft.detail = undefined;
    draft.step = step;
    draft.typing = step !== "done" && (step !== "experience" || Boolean(draft.name)) && !prefersReducedMotion();
  }

  function changeTurn(update: () => void) {
    const current = state.step;
    return firstRunTransition(
      "answer",
      () => {
        if (thread.isConnected && state.step === current && !props.hidden && !busy()) update();
      },
      thread,
    );
  }

  createEffect(
    () => state.typing && state.step,
    (typing) => {
      if (!typing) return;
      const timer = window.setTimeout(() => {
        setState((draft) => {
          draft.typing = false;
        });
      }, TYPING_MS);
      return () => window.clearTimeout(timer);
    },
  );

  createEffect(connected, (ready) => {
    if (!ready) return;
    const place = untrack(() => placeAfterPlan());
    const provider = untrack(() => props.plan?.provider ?? "");
    const changed = untrack(() => interview().planChoice(provider) !== planChoice());
    const saved = untrack(() => selection("plan", provider));
    setState((draft) => {
      if (changed) draft.picks.plan = saved;
      advance(draft, place.step);
      draft.detail = place.detail;
    });
  });

  function positionThread(layout: { waiting: boolean; introducing: boolean }, follow: boolean) {
    const bottom = thread.scrollHeight - thread.clientHeight;
    if (bottom <= 1) return;
    if (layout.introducing) {
      thread.scrollTop = 0;
      return;
    }
    const behavior = follow && !prefersReducedMotion() ? "smooth" : "instant";
    if (layout.waiting) {
      thread.scrollTop = bottom;
      thread.querySelector(".setup-reply[aria-hidden]")?.scrollIntoView({ block: "nearest", behavior: "instant" });
      return;
    }
    const next = thread.querySelector(".setup-next");
    const padding = Number.parseFloat(getComputedStyle(thread).scrollPaddingTop);
    if (next && next.clientHeight + padding * 2 > thread.clientHeight) {
      next.scrollIntoView({ block: "start", behavior });
    } else if (bottom - thread.scrollTop > 1) {
      thread.scrollTo({ top: bottom, behavior });
    }
  }

  createEffect(
    () => ({
      step: state.step,
      waiting: state.typing,
      introducing: state.step === firstStep() && !state.typing && !state.detail && !error(),
      detail: state.detail,
      phone: phoneSetup(),
      signingIn: phone.signingIn(),
      inactive: props.hidden || props.busy,
      applied: applied(),
      applying: applying(),
      error: error(),
    }),
    (current, previous) => {
      if (current.inactive) return;
      positionThread(current, previous?.step === current.step && previous.waiting);
      fades.measure();
      if (current.waiting) return;
      const samePlace =
        previous !== undefined &&
        !previous.waiting &&
        !previous.inactive &&
        previous.step === current.step &&
        previous.detail === current.detail &&
        previous.phone === current.phone &&
        previous.signingIn === current.signingIn;
      const frame = requestAnimationFrame(() => {
        if (samePlace && document.activeElement !== document.body) return;
        const field = thread.querySelector<HTMLInputElement>("#first-name");
        const question = thread.querySelector<HTMLElement>('.question-prompt-page[data-pos="current"]');
        if (question) question.tabIndex = -1;
        const target =
          field ??
          question ??
          thread.querySelector<HTMLElement>(
            ".setup-launch:not(:disabled), .setup-cancel, .setup-continue, .setup-phone-title, .setup-provider, .setup-connect-card",
          );
        if (target && !target.contains(document.activeElement)) target.focus({ preventScroll: true });
      });
      return () => cancelAnimationFrame(frame);
    },
  );

  function back() {
    if (busy()) return;
    props.onClearError?.();
    if (state.step === firstStep()) return props.onBack();
    if (phoneSetup() && phone.signingIn()) return phone.close();
    const previous = state.detail ? state.step : state.step === "connect" ? "plan" : adjacent(-1);
    if (!previous) return;
    setState((draft) => {
      draft.step = previous;
      draft.detail = undefined;
      draft.typing = false;
    });
  }

  function choosePlan(value: string, continued = false) {
    const plan = props.plan;
    if (!plan || busy()) return;
    const choice = interview().planChoice(value);
    const saved = selection("plan", value);
    const place: SavedPlace = choice === "free" ? placeAfterPlan() : { step: "connect" };
    props.onClearError?.();
    setState((draft) => {
      draft.picks.plan = saved;
      advance(draft, place.step);
      draft.detail = place.detail;
    });
    plan.onChoose(choice, continued);
  }

  onSettled(() => {
    if (!props.plan || !continueAt) return;
    const chosen = pick("plan");
    if (chosen) choosePlan(chosen, true);
  });

  function selection(step: PickStep, value: string): FirstRunPick {
    const index = interview()[step]?.[0]?.options?.findIndex((option) => option.label === value) ?? -1;
    return index < 0 ? { text: value } : { index };
  }

  function chooseMultiple(id: string, values: readonly string[]) {
    if (id === "agents") return suggestions.choose(values);
    if (id === "work") return changeGoals(values, state.task);
    if (id !== "tools") return;
    const pages = interview()
      .pages.filter(({ label }) => values.includes(label))
      .map(({ page }) => page);
    setState((draft) => {
      draft.pages = pages;
    });
  }

  function changeGoals(labels: readonly string[], task: string) {
    const chosen = goals()
      .filter(({ label }) => labels.includes(label))
      .map(({ id }) => id);
    if (task === state.task && chosen.join() === state.goals.join()) return;
    unfinished.delete("topic");
    setState((draft) => {
      draft.goals = chosen;
      draft.task = task;
      delete draft.picks.topic;
      if (!goalFocuses(chosen, task).includes("email")) draft.applied = false;
    });
  }

  function answer(values: readonly string[]) {
    const value = values[0] ?? "";
    const current = state.step;
    if (current === "plan") return choosePlan(value);
    if (current === "connect" || current === "done" || current === "name") return;
    props.onClearError?.();
    if (current === "work") {
      const typed = values.find((label) => !goals().some((goal) => goal.label === label)) ?? "";
      changeGoals(values, typed);
    }
    const next = nextStep();
    if (current === "work" || current === "tools" || current === "agents") {
      setState((draft) => {
        advance(draft, next);
      });
      return;
    }
    if (current === "notify" && pick("notify") !== value) props.onNotifications?.(interview().notifyAllowed(value));
    const showPermissions = current === "computer" && interview().computerAllowed(value);
    const showPhone = current === "phone" && interview().phonePlatform(value);
    const saved = selection(current, value);
    setState((draft) => {
      draft.picks[current] = saved;
      if (showPhone) draft.detail = "install";
      else if (showPermissions) {
        advance(draft, "computer");
        draft.detail = "permission";
      } else advance(draft, next);
    });
  }

  function finishPhone(deviceName = "") {
    const next = untrack(nextStep);
    setState((draft) => {
      draft.connectedPhone = deviceName;
      advance(draft, next);
    });
  }

  function toggleSuggestion() {
    if (busy()) return;
    if (writing()) void voice.download();
    else
      setState((draft) => {
        draft.applied = !draft.applied;
      });
  }

  function finish() {
    if (props.plan && !props.plan.connected && planChoice() !== "free") {
      continueAt = { step: "done" };
      setState((draft) => {
        advance(draft, "connect");
      });
      return;
    }
    const experience = interview().level(pick("experience"));
    props.onFinish({
      name: name(),
      experience: experience?.level,
      goals: [...state.goals],
      task: state.task,
      offer: applied() ? offerable() : undefined,
      specialists: suggestions.selected().map((item) => item.specialist),
      pages: Object.fromEntries(interview().pages.map(({ page }) => [page, state.pages.includes(page)])),
      weekly: weekly(),
      phone: state.connectedPhone ? undefined : interview().phonePlatform(pick("phone")),
    });
  }

  return (
    <main
      class="onboarding-screen first-run-screen setup-meet"
      data-step={state.step}
      aria-label={t("onboarding.chat.title")}
      inert={props.busy}
      hidden={props.hidden}
    >
      <div class="setup-scene" aria-hidden="true">
        <FirstRunScene step={sceneStep()} name={name()} focus={focuses()[0]} companions={companions()} />
      </div>
      <section class="setup-chat">
        <header class="setup-bar">
          <Button
            class="setup-back"
            size="sm"
            variant="ghost"
            disabled={busy()}
            onClick={() => {
              if (state.step === firstStep() || phoneSetup()) back();
              else void changeTurn(back);
            }}
          >
            <ArrowLeft />
            {t("common.back")}
          </Button>
          <FirstRunProgress position={step() + 1} total={allSteps().length} />
          <Show when={state.step !== "done" && state.step !== "agents" && !phoneSetup()}>
            <Button
              class="setup-skip"
              size="sm"
              variant="ghost"
              disabled={skipDisabled()}
              onClick={() => props.onFinish()}
            >
              {t("onboarding.chat.skip")}
              <ArrowRight />
            </Button>
          </Show>
        </header>
        <div
          class={["setup-thread", fades.classes()]}
          ref={(element) => {
            thread = element;
            fades.bind(element);
          }}
          onScroll={fades.measure}
        >
          <div class="setup-content" ref={fades.watch} data-typing={state.typing ? "" : undefined}>
            <Show when={state.step === firstStep()}>
              <div class="setup-intro">
                <h1>{t("onboarding.chat.title")}</h1>
              </div>
            </Show>
            <Show when={history()} keyed>
              {(exchange) => (
                <BubbleGroup class="setup-history" role="log" aria-label={GUIDE_NAME}>
                  <SetupReply text={exchange.question} />
                  <SetupReply text={exchange.answer} user />
                  <Show when={exchange.reply}>{(text) => <SetupReply text={text()} typing={state.typing} />}</Show>
                </BubbleGroup>
              )}
            </Show>
            <Show when={state.step === "done"}>
              <BubbleGroup class="setup-history setup-finale" role="status">
                <Show when={!error()}>
                  <SetupReply text={readyMessage()} />
                </Show>
              </BubbleGroup>
            </Show>
            <Show when={state.step !== "done"}>
              <div class="setup-next" inert={state.typing} aria-hidden={state.typing ? "true" : undefined}>
                <Show when={state.step === "name"}>
                  <form
                    class="setup-greeting"
                    onSubmit={(event) => {
                      event.preventDefault();
                      if (busy()) return;
                      void changeTurn(() => {
                        props.onClearError?.();
                        setState((draft) => {
                          draft.name = draft.name.trim();
                          advance(draft, "experience");
                        });
                      });
                    }}
                  >
                    <label class="question-prompt-title" for="first-name">
                      {t("onboarding.chat.name")}
                    </label>
                    <Input
                      id="first-name"
                      autocomplete="given-name"
                      placeholder={t("onboarding.chat.placeholder")}
                      dir="auto"
                      maxlength={INPUT_LIMITS.agentName}
                      value={state.name}
                      onValueChange={(value) =>
                        setState((draft) => {
                          draft.name = value;
                        })
                      }
                    />
                    <div class="setup-actions">
                      <Button type="submit">
                        {t("common.continue")} <ArrowRight />
                      </Button>
                    </div>
                  </form>
                </Show>
                <Show when={state.step === "connect" && props.plan}>
                  {(plan) => (
                    <>
                      {plan().card()}
                      <div class="setup-actions">
                        {plan().actions?.()}
                        <Button
                          variant="ghost"
                          disabled={busy()}
                          onClick={() => void changeTurn(() => choosePlan(freeLabel()))}
                        >
                          {t("onboarding.choice.startFreeInstead")}
                        </Button>
                      </div>
                    </>
                  )}
                </Show>
                <Show keyed when={questions()}>
                  {(current) => (
                    <QuestionPromptBubble
                      questions={current}
                      initialPicks={initialPicks()}
                      drafts={drafts()}
                      onDraftsChange={(values) => rememberDraft(current[0]?.id, values)}
                      onMultiSelectChange={chooseMultiple}
                      onAnswerPendingChange={setAnswerPending}
                      allowEmptySelection
                      submitLabel={submitLabel()}
                      answerLimit={INPUT_LIMITS.agentDescription}
                      allowCustomAnswer={customPlaceholder() !== undefined}
                      customPlaceholder={customPlaceholder()}
                      optionIcon={optionIcon}
                      optionHint={suggestions.hint}
                      customIcon={() => <Pencil />}
                      onOpenLink={(url) => void onboardingPort().openUrl(url)}
                      onSubmit={async (answers) => {
                        if (!Object.keys(answers).length) return false;
                        const values = Object.values(answers)[0] ?? [];
                        await changeTurn(() => answer(values));
                        return true;
                      }}
                    />
                  )}
                </Show>
                <Show when={state.step === "agents" && suggestions.failed()}>
                  <div class="setup-actions">
                    <Button variant="outline" onClick={() => void suggestions.retry()}>
                      {t("common.retry")}
                    </Button>
                  </div>
                </Show>
                <Show when={permissionsShown()}>
                  <div class="setup-computer">
                    <ComputerUseSetup variant="chat" />
                    <div class="setup-actions">
                      <Button
                        class="setup-continue"
                        onClick={() =>
                          void changeTurn(() => {
                            setState((draft) => {
                              advance(draft, nextStep());
                            });
                          })
                        }
                      >
                        {t("common.continue")} <ArrowRight />
                      </Button>
                    </div>
                  </div>
                </Show>
                <Show when={phoneSetup()} keyed>
                  {(platform) => <FirstRunPhone platform={platform} phone={phone} onLater={() => finishPhone()} />}
                </Show>
              </div>
            </Show>
            <Show when={error()}>
              <p class="onboarding-error" role="alert">
                {error()} <ErrorReference reference={props.reference} />
              </p>
            </Show>
            <Show when={state.step === "done"}>
              <Show when={pendingVoice() || applying()}>
                <div class="setup-progress">
                  <strong>
                    {t("common.download")} · {format.percent(progress() / 100)}
                  </strong>
                  <Progress aria-label={t("onboarding.chat.writing.action")} value={progress()} />
                </div>
              </Show>
              <div class="setup-actions">
                <Show when={applying()}>
                  <Button class="setup-cancel" variant="outline" onClick={() => void voice.cancel()}>
                    {t("common.cancel")}
                  </Button>
                </Show>
                <Show when={writing() && voice.state.error && !voice.state.status}>
                  <Button variant="outline" onClick={() => void voice.load()}>
                    {t("common.retry")}
                  </Button>
                </Show>
                <Show keyed when={!applying() && offer()}>
                  {(choice) => (
                    <Button variant="outline" aria-pressed={pressed()} onClick={toggleSuggestion}>
                      <Show when={applied()}>
                        <Check />
                      </Show>
                      <Show when={choice.kind === "email" && !applied()}>
                        <Mail />
                      </Show>
                      <Show when={choice.kind === "dictation"}>
                        <Mic />
                      </Show>
                      {choice.action}
                      {downloadSize()}
                    </Button>
                  )}
                </Show>
                <Button class="setup-launch" disabled={busy()} onClick={finish}>
                  <Show
                    when={props.busy && props.saveStatus}
                    fallback={
                      <>
                        {props.error ? t("common.retry") : t("onboarding.action.open")} <ArrowRight />
                      </>
                    }
                  >
                    {(status) => (
                      <>
                        <Spinner size="sm" />
                        {status()}
                      </>
                    )}
                  </Show>
                </Button>
              </div>
            </Show>
          </div>
        </div>
        <Show when={state.step === "plan" && props.plan}>
          {(plan) => <footer class="setup-footer">{plan().consent()}</footer>}
        </Show>
        <Show when={downloadShown()}>
          <footer class="setup-footer">
            <SetupDownload progress={props.plan?.progress ?? null} />
          </footer>
        </Show>
      </section>
    </main>
  );
}
