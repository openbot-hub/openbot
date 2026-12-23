import { INPUT_LIMITS } from "@openbot/contracts/input-limits";
import {
  type AgentPromptQuestion,
  type AgentPromptResolution,
  MCP_ELICITATION_DECISION_QUESTION_ID,
} from "@openbot/contracts/ipc";
import {
  Bubble,
  BubbleContent,
  Button,
  ChevronRight,
  MessageCircleQuestionMark,
  Pencil,
  Questionnaire,
  Spinner,
} from "@openbot/ui";
import { useText } from "@openbot/ui/text";
import { prefersReducedMotion } from "@openbot/ui/utils";
import { createSignal, createStore, createUniqueId, For, onCleanup, onSettled, Show, untrack } from "solid-js";
import { useCardAccent } from "../features/conversation/CardAgent";
import {
  MarkdownInlineText,
  MarkdownMessageText,
  markdownPlainText,
} from "../features/conversation/MarkdownMessageText";
import { type SendShortcut, sendShortcutAriaKey, submitsOnEnter } from "../features/conversation/send-shortcut";
import { type ClosedUiBlockStatus, StatusMark } from "../features/conversation/ui-blocks/card-status";
import { OptionAnswers } from "../features/conversation/ui-blocks/OptionAnswers";
import { OptionMark } from "../features/conversation/ui-blocks/OptionMark";
import { optionIndexForKey } from "../features/conversation/ui-blocks/ui-block-support";

export interface QuestionPromptComposerAnswer {
  available: () => boolean;
  answer: (text: string) => boolean;
  step: () => { current: number; total: number };
}

export interface QuestionPromptBubbleProps {
  questions: AgentPromptQuestion[];
  pending?: boolean;
  readOnly?: boolean;
  resolution?: AgentPromptResolution | null;
  elementRef?: (element: HTMLDivElement | undefined) => void;
  sendShortcut?: SendShortcut | undefined;
  onSubmit: (answers: Record<string, string[]>) => Promise<boolean>;
  onResolutionPresented?: () => void;
  onOpenLink: (url: string) => void;
  registerComposerAnswer?: ((answer: QuestionPromptComposerAnswer) => () => void) | undefined;
  drafts?: Record<string, string> | undefined;
  onDraftsChange?: ((drafts: Record<string, string> | undefined) => void) | undefined;
}

const PICK_HOLD_MS = 180;

const queuedStageFits: Array<() => (() => void) | undefined> = [];

function queueStageFit(measure: () => (() => void) | undefined): void {
  if (queuedStageFits.length === 0) {
    queueMicrotask(() => {
      const writes = queuedStageFits.splice(0).map((queued) => queued());
      for (const write of writes) write?.();
    });
  }
  queuedStageFits.push(measure);
}

function acceptsComposerAnswer(question: AgentPromptQuestion): boolean {
  return !question.isSecret && question.id !== MCP_ELICITATION_DECISION_QUESTION_ID;
}

const hasOptions = (question: AgentPromptQuestion) => (question.options?.length ?? 0) > 0;

function motionDuration(element: HTMLElement, property: string, fallback: number): number {
  if (prefersReducedMotion()) return 0;
  const value = getComputedStyle(element).getPropertyValue(property).trim();
  if (value.endsWith("ms")) return Number.parseFloat(value) || fallback;
  if (value.endsWith("s")) return (Number.parseFloat(value) || fallback / 1_000) * 1_000;
  return fallback;
}

function summaryResolution(questions: AgentPromptQuestion[], answers: Record<string, string[]>): AgentPromptResolution {
  if (Object.keys(answers).length === 0) return { status: "cancelled" };
  return {
    status: "answered",
    responses: Object.fromEntries(
      questions.map((question) => {
        const values = answers[question.id] ?? [];
        if (values.length === 0) return [question.id, { status: "skipped" }];
        return [question.id, question.isSecret ? { status: "answered" } : { status: "answered", answers: [...values] }];
      }),
    ),
  };
}

function QuestionText(props: { question: string; onOpenLink: (url: string) => void }) {
  return (
    <MarkdownInlineText body={props.question} agents={[]} onSelectAgent={() => {}} onOpenLink={props.onOpenLink} />
  );
}

function isBlockQuestion(question: string): boolean {
  return question.trim().includes("\n");
}

function QuestionBody(props: { question: string; onOpenLink: (url: string) => void }) {
  return (
    <div class="question-prompt-body">
      <MarkdownMessageText body={props.question} agents={[]} onSelectAgent={() => {}} onOpenLink={props.onOpenLink} />
    </div>
  );
}

type PagePosition = "prev" | "current" | "next";

interface PromptState {
  step: number;
  picks: Record<string, string[]>;
  drafts: Record<string, string>;
  submitting: boolean;
  advancing: boolean;
  announced: string;
  sent: AgentPromptResolution | null;
}

export function QuestionPromptBubble(props: QuestionPromptBubbleProps) {
  const { t, format, sourceText } = useText();
  const cardAccent = useCardAccent();
  const optionText = (question: AgentPromptQuestion, text: string) =>
    question.id === MCP_ELICITATION_DECISION_QUESTION_ID ? sourceText(text) : text;
  const total = () => props.questions.length;
  const [state, setState] = createStore<PromptState>({
    step: untrack(() => (props.resolution ? props.questions.length : 0)),
    picks: {},
    drafts: untrack(() => ({ ...props.drafts })),
    submitting: false,
    advancing: false,
    announced: "",
    sent: null,
  });
  const animateEntrance = untrack(() => !props.resolution);
  let stage: HTMLDivElement | undefined;
  let card: HTMLDivElement | undefined;
  let otherInput: HTMLInputElement | undefined;
  let holdTimer: number | undefined;
  let presentTimer: number | undefined;
  let resolutionPresentationPending = false;

  const resolution = () => props.resolution ?? state.sent;
  const resolved = () => resolution() !== null;
  const index = () => Math.min(state.step, Math.max(0, total() - 1));
  const busy = () => Boolean(props.readOnly || props.pending || state.submitting || resolved());
  const position = (page: number): PagePosition => {
    const step = resolved() ? total() : state.step;
    return page < step ? "prev" : page === step ? "current" : "next";
  };

  function answerOf(question: AgentPromptQuestion): string[] {
    const typed = state.drafts[question.id]?.trim() ?? "";
    const picked = state.picks[question.id] ?? [];
    if (!question.multiSelect) return typed ? [typed] : picked.slice(0, 1);
    const labels = (question.options ?? []).map((option) => option.label).filter((label) => picked.includes(label));
    return typed ? [...labels, typed] : labels;
  }

  const currentQuestion = () => props.questions[index()];
  const canGoOn = () => {
    const question = currentQuestion();
    return Boolean(question && answerOf(question).length > 0);
  };

  const sending = () => Boolean(state.submitting || props.pending);
  const showsNext = () => {
    return sending() || (canGoOn() && !state.advancing);
  };

  function stopAdvancing(): void {
    window.clearTimeout(holdTimer);
    setState((draft) => {
      draft.advancing = false;
    });
  }

  onCleanup(() => {
    window.clearTimeout(holdTimer);
    window.clearTimeout(presentTimer);
    if (resolutionPresentationPending) presentResolution();
    props.elementRef?.(undefined);
  });

  function measureStage(step = resolved() ? total() : state.step): (() => void) | undefined {
    const target = stage;
    const page = target?.children[step];
    if (!target?.isConnected || !(page instanceof HTMLElement)) return undefined;
    const height = `${page.offsetHeight}px`;
    return () => {
      target.style.height = height;
    };
  }

  function fitStage(step?: number) {
    measureStage(step)?.();
  }

  onSettled(() => {
    if (!stage) return;
    const observer = new ResizeObserver(() => fitStage());
    for (const page of Array.from(stage.children)) observer.observe(page);
    queueStageFit(() => measureStage());
    return () => observer.disconnect();
  });

  function goTo(step: number): void {
    stopAdvancing();
    const next = Math.max(0, Math.min(total(), step));
    const keepFocus = stage?.closest(".question-prompt-bubble")?.contains(document.activeElement) ?? false;
    const toOption = keepFocus && document.activeElement?.matches(":focus-visible") === true;
    const question = props.questions[next];
    setState((draft) => {
      draft.step = next;
      draft.announced = keepFocus || !question ? "" : markdownPlainText(question.question);
    });
    fitStage(next);
    if (keepFocus) {
      queueMicrotask(() => {
        const page = stage?.children[next];
        const target =
          next < total() && toOption
            ? (page?.querySelector<HTMLElement>("input:checked") ?? page?.querySelector<HTMLElement>("input"))
            : null;
        (target ?? stage)?.focus({ preventScroll: true });
      });
    }
    if (next < total()) queueMicrotask(revealCardTop);
  }

  function revealCardTop(): void {
    const scroller = card && scrollingAncestor(card);
    if (card && scroller && card.getBoundingClientRect().top < scroller.getBoundingClientRect().top) {
      card.scrollIntoView({ block: "start" });
    }
  }

  function presentResolution(): void {
    if (!resolutionPresentationPending) return;
    resolutionPresentationPending = false;
    props.onResolutionPresented?.();
  }

  function reportDrafts(changed: Record<string, string>): void {
    const drafts = { ...state.drafts, ...changed };
    const typed = props.questions.flatMap((question) => {
      const text = drafts[question.id] ?? "";
      return !question.isSecret && text.trim() ? [[question.id, text] as const] : [];
    });
    props.onDraftsChange?.(typed.length > 0 ? Object.fromEntries(typed) : undefined);
  }

  async function submit(result: Record<string, string[]>): Promise<void> {
    if (busy()) return;
    stopAdvancing();
    setState((draft) => {
      draft.submitting = true;
    });
    let completed = false;
    try {
      completed = await props.onSubmit(result);
    } catch {
      completed = false;
    }
    setState((draft) => {
      draft.submitting = false;
      if (completed) draft.sent = summaryResolution(props.questions, result);
    });
    if (!completed) return;
    props.onDraftsChange?.(undefined);
    resolutionPresentationPending = true;
    goTo(total());
    const duration = stage ? motionDuration(stage, "--page-slide-dur", 250) : 0;
    presentTimer = window.setTimeout(presentResolution, duration);
  }

  function goOn(page: number, values?: string[]): void {
    stopAdvancing();
    if (busy()) return;
    if (page < total() - 1) {
      goTo(page + 1);
      return;
    }
    void submit(
      Object.fromEntries(
        props.questions.map((question, questionIndex) => [
          question.id,
          questionIndex === page && values ? values : answerOf(question),
        ]),
      ),
    );
  }

  function choose(question: AgentPromptQuestion, page: number, label: string): void {
    if (busy()) return;
    if (question.multiSelect) {
      setState((draft) => {
        const picked = draft.picks[question.id];
        if (!picked) {
          draft.picks[question.id] = [label];
          return;
        }
        const at = picked.indexOf(label);
        if (at === -1) picked.push(label);
        else picked.splice(at, 1);
      });
      return;
    }
    setState((draft) => {
      draft.picks[question.id] = [label];
      draft.drafts[question.id] = "";
      draft.advancing = true;
    });
    reportDrafts({ [question.id]: "" });
    window.clearTimeout(holdTimer);
    holdTimer = window.setTimeout(() => goOn(page, [label]), PICK_HOLD_MS);
  }

  function type(question: AgentPromptQuestion, value: string): void {
    stopAdvancing();
    setState((draft) => {
      draft.drafts[question.id] = value;
      if (!question.multiSelect && value.trim()) draft.picks[question.id] = [];
    });
    reportDrafts({ [question.id]: value });
  }

  function skip(page: number): void {
    const question = props.questions[page];
    if (!question || busy()) return;
    setState((draft) => {
      draft.picks[question.id] = [];
      draft.drafts[question.id] = "";
    });
    reportDrafts({ [question.id]: "" });
    goOn(page, []);
  }

  function composerAnswerAvailable(): boolean {
    const question = currentQuestion();
    return Boolean(question && state.step < total() && acceptsComposerAnswer(question) && !busy());
  }

  function answerFromComposer(text: string): boolean {
    const page = index();
    const question = props.questions[page];
    const value = text.trim();
    if (!question || !value || value.length > INPUT_LIMITS.promptAnswerText || !composerAnswerAvailable()) return false;
    const picked = question.multiSelect
      ? (question.options ?? []).map((option) => option.label).filter((label) => answerOf(question).includes(label))
      : [];
    type(question, value);
    goOn(page, [...picked, value]);
    return true;
  }

  onSettled(() =>
    props.registerComposerAnswer?.({
      available: composerAnswerAvailable,
      answer: answerFromComposer,
      step: () => ({ current: index() + 1, total: total() }),
    }),
  );

  function handleShortcut(event: KeyboardEvent, question: AgentPromptQuestion, page: number): void {
    if (busy() || event.metaKey || event.ctrlKey || event.altKey) return;
    const target = event.target;
    if (target instanceof HTMLTextAreaElement) return;
    if (target instanceof HTMLInputElement && target.type !== "radio" && target.type !== "checkbox") return;
    if (target instanceof Element && target.closest("a, button")) return;
    const options = question.options ?? [];
    if (event.key === "Enter") {
      event.preventDefault();
      if (answerOf(question).length > 0) goOn(page);
      return;
    }
    if (moveChoiceFocus(event, otherInput)) return;
    const optionIndex = optionIndexForKey(event.key);
    const option = options[optionIndex];
    if (option) {
      event.preventDefault();
      choose(question, page, option.label);
    } else if (options.length > 0 && optionIndex === options.length) {
      event.preventDefault();
      otherInput?.focus();
    }
  }

  function handleCustomKey(event: KeyboardEvent, question: AgentPromptQuestion, page: number): void {
    if (event.isComposing || event.keyCode === 229) return;
    if (!submitsOnEnter(event, props.sendShortcut, "single")) return;
    event.preventDefault();
    if (answerOf(question).length > 0) goOn(page);
  }

  function isPicked(question: AgentPromptQuestion, label: string): boolean {
    if (!question.multiSelect && state.drafts[question.id]?.trim()) return false;
    return state.picks[question.id]?.includes(label) ?? false;
  }

  const detail = (question: AgentPromptQuestion) =>
    question.detail ?? (question.multiSelect ? t("prompt.question.chooseAll") : undefined);

  function givenAnswer(question: AgentPromptQuestion): string {
    const values = answerOf(question);
    if (values.length === 0) return t("prompt.question.skipped");
    return question.isSecret ? t("prompt.question.privateAnswer") : values.join(", ");
  }

  const givenStatus = (question: AgentPromptQuestion): ClosedUiBlockStatus =>
    answerOf(question).length > 0 ? "answered" : "closed";

  function QuestionPage(pageProps: { question: AgentPromptQuestion; page: number }) {
    const question = () => pageProps.question;
    return (
      <section
        class="question-prompt-page"
        data-pos={position(pageProps.page)}
        inert={position(pageProps.page) !== "current"}
        aria-hidden={position(pageProps.page) !== "current" ? "true" : undefined}
        aria-label={markdownPlainText(question().question)}
        onKeyDown={(event) => handleShortcut(event, question(), pageProps.page)}
      >
        <Show when={pageProps.page > 0}>
          <ul class="ui-block-answers question-prompt-given">
            <For each={props.questions.slice(0, pageProps.page)}>
              {(earlier) => (
                <li class="ui-block-answer">
                  <span class="ui-block-mark">
                    <StatusMark status={givenStatus(earlier)} />
                  </span>
                  <span class="ui-block-option-text">
                    {markdownPlainText(earlier.question)}{" "}
                    <span class="question-prompt-given-value">{givenAnswer(earlier)}</span>
                  </span>
                </li>
              )}
            </For>
          </ul>
        </Show>
        <header class="ui-block-header question-prompt-header">
          <span class="ui-block-mark" aria-hidden="true">
            <MessageCircleQuestionMark />
          </span>
          <div class="ui-block-heading">
            <Show
              when={!isBlockQuestion(question().question)}
              fallback={<QuestionBody question={question().question} onOpenLink={props.onOpenLink} />}
            >
              <Questionnaire.Title class="ui-block-title question-prompt-title">
                <QuestionText question={question().question} onOpenLink={props.onOpenLink} />
              </Questionnaire.Title>
            </Show>
            <Show when={total() > 1}>
              <span class="ui-block-aside question-prompt-position" aria-hidden="true">
                {t("app.questionnaire.step", { current: pageProps.page + 1, total: total() })}
              </span>
            </Show>
            <Show when={detail(question())}>
              {(text) => (
                <Questionnaire.Description class="ui-block-subtitle question-prompt-detail">
                  {text()}
                </Questionnaire.Description>
              )}
            </Show>
          </div>
        </header>
        <Show
          when={hasOptions(question())}
          fallback={
            <div class="question-prompt-open">
              <AnswerInput
                question={question()}
                page={pageProps.page}
                placeholder={question().isSecret ? undefined : t("prompt.question.typeAnswer")}
              />
            </div>
          }
        >
          <Questionnaire.Choices
            class="question-prompt-options"
            role={question().multiSelect ? "group" : "radiogroup"}
            aria-label={markdownPlainText(question().question)}
          >
            <For each={question().options ?? []}>
              {(option, optionIndex) => (
                <Questionnaire.Choice
                  class="ui-block-option question-prompt-option"
                  name={question().id}
                  value={option.label}
                  multiple={question().multiSelect === true}
                  checked={isPicked(question(), option.label)}
                  disabled={busy()}
                  onChange={(value) => choose(question(), pageProps.page, value)}
                >
                  <OptionMark
                    number={optionIndex() + 1}
                    checked={isPicked(question(), option.label)}
                    multiple={question().multiSelect === true}
                  />
                  <span class="ui-block-option-text">
                    <span class="ui-block-option-label">{optionText(question(), option.label)}</span>
                    <Show when={option.description}>
                      <span class="ui-block-option-meta">{optionText(question(), option.description)}</span>
                    </Show>
                  </span>
                </Questionnaire.Choice>
              )}
            </For>
          </Questionnaire.Choices>
        </Show>
      </section>
    );
  }

  function AnswerInput(inputProps: {
    question: AgentPromptQuestion;
    page: number;
    placeholder?: string | undefined;
    id?: string | undefined;
    class?: string | undefined;
    onElement?: ((element: HTMLInputElement) => void) | undefined;
  }) {
    const question = () => inputProps.question;
    return (
      <Questionnaire.Input
        id={inputProps.id}
        class={inputProps.class}
        ref={(element: HTMLInputElement) => inputProps.onElement?.(element)}
        type={question().isSecret ? "password" : "text"}
        value={state.drafts[question().id] ?? ""}
        placeholder={inputProps.placeholder ?? t("prompt.question.privatePlaceholder")}
        aria-label={t("prompt.question.customAnswerFor", { question: markdownPlainText(question().question) })}
        aria-keyshortcuts={sendShortcutAriaKey(props.sendShortcut ?? "enter")}
        maxlength={INPUT_LIMITS.promptAnswerText}
        disabled={busy()}
        onValueChange={(value) => type(question(), value)}
        onKeyDown={(event) => handleCustomKey(event, question(), inputProps.page)}
      />
    );
  }

  function OtherAnswer() {
    const inputId = createUniqueId();
    const optionQuestion = () => {
      const question = currentQuestion();
      return question && hasOptions(question) ? question : undefined;
    };
    return (
      <Show when={optionQuestion()} keyed>
        {(question) => (
          <label class="ui-block-other" for={inputId}>
            <span class="ui-block-mark" aria-hidden="true">
              <Pencil />
            </span>
            <AnswerInput
              id={inputId}
              class="ui-block-other-input"
              question={question}
              page={props.questions.indexOf(question)}
              placeholder={question.isSecret ? undefined : t("prompt.question.somethingElse")}
              onElement={(element) => {
                otherInput = element;
              }}
            />
          </label>
        )}
      </Show>
    );
  }

  function givenText(question: AgentPromptQuestion): string | null {
    const current = resolution();
    if (current?.status !== "answered") return null;
    const response = current.responses[question.id];
    if (!response || response.status === "skipped") return null;
    if (question.isSecret || !response.answers) return t("prompt.question.privateAnswer");
    if (response.answers.length === 0) return null;
    return format.list(response.answers.map((answer) => optionText(question, answer)));
  }

  const statusTitle = () => {
    const status = resolution()?.status;
    if (status === "cancelled") return t("prompt.question.cancelled");
    if (status === "expired") return t("prompt.question.expired");
    return t("prompt.question.answersSent");
  };

  function SummaryEntry(entryProps: { question: AgentPromptQuestion }) {
    const question = () => entryProps.question;
    const [expanded, setExpanded] = createSignal(false);
    const titleId = createUniqueId();
    const optionsId = createUniqueId();
    const answered = () => resolution()?.status === "answered";
    const status = (): ClosedUiBlockStatus => {
      if (resolution()?.status === "expired") return "expired";
      return givenText(question()) === null ? "closed" : "answered";
    };
    const outcome = () => {
      if (answered()) return givenText(question()) ?? t("prompt.question.skipped");
      return resolution()?.status === "expired" ? t("uiBlock.outcome.expired") : t("uiBlock.outcome.closed");
    };
    const expandable = () => !answered() && hasOptions(question());
    const optionRows = () =>
      (question().options ?? []).map((option, index) => ({
        number: index + 1,
        text: optionText(question(), option.label),
        meta: option.description ? optionText(question(), option.description) : undefined,
      }));
    return (
      <section class="question-prompt-section" aria-label={markdownPlainText(question().question)}>
        <div class="ui-block-header">
          <span class="ui-block-mark">
            <StatusMark status={status()} />
          </span>
          <div class="ui-block-heading">
            <Show
              when={!isBlockQuestion(question().question)}
              fallback={<QuestionBody question={question().question} onOpenLink={props.onOpenLink} />}
            >
              <h2 id={titleId} class="ui-block-title question-prompt-title">
                <QuestionText question={question().question} onOpenLink={props.onOpenLink} />
              </h2>
            </Show>
            <span class="ui-block-outcome" role={answered() ? undefined : "status"} data-status={status()}>
              {outcome()}
            </span>
          </div>
          <Show when={expandable()}>
            <Button
              type="button"
              variant="ghost"
              size="icon-xs"
              class="ui-block-open"
              aria-label={t("update.provider.showDetails")}
              aria-describedby={titleId}
              aria-expanded={expanded() ? "true" : "false"}
              aria-controls={expanded() ? optionsId : undefined}
              onClick={() => setExpanded((open) => !open)}
            >
              <ChevronRight aria-hidden="true" />
            </Button>
          </Show>
        </div>
        <Show when={expandable() && expanded()}>
          <div id={optionsId}>
            <OptionAnswers rows={optionRows()} />
          </div>
        </Show>
      </section>
    );
  }

  function Summary() {
    return (
      <section
        class="question-prompt-page question-prompt-summary"
        data-pos={position(total())}
        data-status={resolution()?.status}
        inert={!resolved()}
        aria-label={resolved() ? statusTitle() : undefined}
      >
        <Show when={resolved()}>
          <Show when={resolution()?.status === "answered"}>
            <p class="sr-only" role="status">
              {statusTitle()}
            </p>
          </Show>
          <For each={props.questions}>{(question) => <SummaryEntry question={question} />}</For>
        </Show>
      </section>
    );
  }

  return (
    <Bubble
      ref={(element) => {
        card = element;
        props.elementRef?.(element);
      }}
      variant="muted"
      class={["question-prompt-bubble", cardAccent.classes()]}
      style={cardAccent.style()}
      data-state={resolved() ? "done" : busy() ? "pending" : "idle"}
      data-entrance={animateEntrance ? "" : undefined}
    >
      <BubbleContent>
        <Show
          when={total() > 0}
          fallback={
            <section class="question-prompt-empty" aria-label={t("prompt.question.label")}>
              <strong>{t("prompt.question.emptyTitle")}</strong>
              <span>{t("prompt.question.emptyBody")}</span>
            </section>
          }
        >
          <Questionnaire.Root
            class="question-prompt-form"
            current={index() + 1}
            total={total()}
            disabled={busy()}
            aria-label={t("prompt.question.label")}
            onPrevious={() => goTo(index() - 1)}
            onSkip={() => skip(index())}
            onSubmit={(event) => event.preventDefault()}
          >
            <p class="sr-only" aria-live="polite">
              {resolved() ? "" : state.announced}
            </p>
            <div ref={stage} class="question-prompt-stage" tabindex="-1">
              <For each={props.questions}>{(question, page) => <QuestionPage question={question} page={page()} />}</For>
              <Summary />
            </div>
            <div
              class="question-prompt-fold"
              data-open={resolved() ? "false" : "true"}
              inert={resolved()}
              aria-hidden={resolved() ? "true" : undefined}
            >
              <div class="question-prompt-fold-inner">
                <footer class="question-prompt-footer">
                  <Show when={total() > 1}>
                    <Questionnaire.Progress class="sr-only" />
                  </Show>
                  <OtherAnswer />
                  <span class="question-prompt-actions">
                    <Show when={index() > 0}>
                      <Questionnaire.Previous variant="ghost" size="sm">
                        {t("common.back")}
                      </Questionnaire.Previous>
                    </Show>
                    <Show
                      when={showsNext()}
                      fallback={
                        <Questionnaire.Skip variant="ghost" size="sm">
                          {t("prompt.question.skip")}
                        </Questionnaire.Skip>
                      }
                    >
                      <Button type="button" size="sm" disabled={busy()} onClick={() => goOn(index())}>
                        <Show
                          when={sending()}
                          fallback={index() === total() - 1 ? t("common.done") : t("prompt.question.next")}
                        >
                          <Spinner size="sm" />
                          {t("common.sending")}
                        </Show>
                      </Button>
                    </Show>
                  </span>
                </footer>
              </div>
            </div>
          </Questionnaire.Root>
        </Show>
      </BubbleContent>
    </Bubble>
  );
}

function scrollingAncestor(element: HTMLElement): HTMLElement | undefined {
  for (let node = element.parentElement; node; node = node.parentElement) {
    if (/auto|scroll/.test(getComputedStyle(node).overflowY)) return node;
  }
  return undefined;
}

const CHOICE_FOCUS_STEP: Record<string, number> = { ArrowDown: 1, ArrowRight: 1, ArrowUp: -1, ArrowLeft: -1 };

function moveChoiceFocus(event: KeyboardEvent, last: HTMLInputElement | undefined): boolean {
  const step = CHOICE_FOCUS_STEP[event.key];
  const target = event.target;
  if (!step || !(target instanceof HTMLInputElement) || !(event.currentTarget instanceof HTMLElement)) return false;
  const choices = [...event.currentTarget.querySelectorAll<HTMLInputElement>(".question-prompt-options input")];
  const next = [...choices, last][choices.indexOf(target) + step];
  event.preventDefault();
  next?.focus();
  return true;
}
