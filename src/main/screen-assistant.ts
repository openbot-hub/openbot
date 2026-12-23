import { randomUUID } from "node:crypto";
import {
  SCREEN_ASSISTANT_QUEUE_LIMIT,
  SCREEN_ASSISTANT_TEXT,
  SCREEN_INK_LIMIT,
  type ScreenAskImage,
  type ScreenAssistantCommand,
  type ScreenAssistantView,
  type ScreenInkMark,
} from "@openbot/contracts/ipc";
import {
  SCREEN_ASSISTANT_PROMPT_LIMIT,
  type ScreenAssistantAnswer,
  type ScreenReplyPreview,
} from "@openbot/contracts/team-protocol/screen-assistant-v1";
import type { AppTranslate } from "@openbot/i18n";
import { sourceText } from "@openbot/i18n/source";
import { createOpenBotLogger, redactSecrets, toLogValue } from "@openbot/logging";
import { Cause, Deferred, Effect, Fiber, Result } from "effect";
import type { Point } from "electron";
import {
  type AnnotationSurface,
  buttonOutline,
  drawingOnly,
  outlineMark,
  outlineSelection,
  pointerSpot,
  pointMarks,
  previousPoint,
  type ScreenAnnotation,
  screenAnnotation,
  visiblePoint,
} from "./screen-assistant-annotation";
import { approvalAnswer, approvalDecision, approvalPrompt } from "./screen-assistant-approval";
import {
  bindButtons,
  buttonLabel,
  buttonSequence,
  localButtons,
  namedButton,
  type ScreenButton,
} from "./screen-assistant-buttons";
import { editPlaces, editSamples, missingEdits, undrawnEdits } from "./screen-assistant-canvas";
import { consequentialButton } from "./screen-assistant-consequence";
import {
  type AssistantTarget,
  DriverRefusal,
  inputFollowsInOrder,
  isBrowserWindow,
  keyboardFollow,
  needsSystemPointer,
  type PreparedClick,
  pointsOf,
  promptInTheWay,
  retitledWindow,
  type ScreenAssistantDesktop,
  sameAssistantWindow,
  TextFieldLeft,
  type WindowRaise,
} from "./screen-assistant-desktop";
import { type DrawingItem, EarlyDrawing } from "./screen-assistant-early-drawing";
import { publicFailure } from "./screen-assistant-failure";
import {
  changedShare,
  ScreenFrameHistory,
  type ScreenRegion,
  type ScreenTiles,
  sameRegion,
  screenTiles,
  visualCheck,
} from "./screen-assistant-frames";
import type { ScreenInkProgress } from "./screen-assistant-ink-stream";
import {
  type LocalStep,
  localCommand,
  menuCommand,
  menuName,
  navigationKey,
  scrollAction,
} from "./screen-assistant-local";
import { ScreenObservation } from "./screen-assistant-observation";
import {
  type AssistantAction,
  type AssistantContext,
  type AssistantImageSize,
  type AssistantPlan,
  type AssistantRequest,
  assistantPlan,
  assistantPrompt,
  type CanvasEdit,
  clickInstruction,
  clickTargets,
  closesTalk,
  directClickCount,
  finalStep,
  groupClicks,
  needsAssistantConfirmation,
  overlayCue,
  plainClick,
  pointerClick,
  pointPrompt,
  quickReply,
  refersToPointer,
  requestedLinkBrowser,
  restorableRemoval,
  saidForLater,
  UNREADABLE_ANSWER,
  voiceFiller,
} from "./screen-assistant-plan";
import {
  DEFAULT_REPLY_STYLE,
  type PlacedPlan,
  placedReply,
  type ReplyLayout,
  type ReplyRequest,
  type ReplyStyle,
  readReplyRequest,
  replyLocation,
  replyRegions,
  screenReplyLayout,
} from "./screen-assistant-reply";
import { SpokenSentence } from "./screen-assistant-sentence";
import { localShapes } from "./screen-assistant-shapes";
import { ScreenSpeech } from "./screen-assistant-speech";
import { type ScreenTargetTracker, trackScreenTarget } from "./screen-assistant-tracking";
import { gridToDesktop, gridToImage } from "./screen-geometry";

const logger = createOpenBotLogger("screen-assistant");
const logsRequestText = !!process.env.ELECTRON_RENDERER_URL;

export interface ScreenAssistantOptions {
  surface: AnnotationSurface;
  linkBrowser?: () => string;
  desktop: Pick<
    ScreenAssistantDesktop,
    | "available"
    | "stopped"
    | "stop"
    | "front"
    | "buttons"
    | "checkButton"
    | "navigationWithoutField"
    | "containsPoints"
    | "promptCovers"
    | "focusAt"
    | "returnToWindow"
    | "inputWindow"
    | "besidePopover"
    | "appAction"
    | "menuCommand"
    | "prepareClick"
    | "pageOnOtherDisplay"
    | "perform"
    | "finish"
  >;
  translate: AppTranslate;
  sharing: () => boolean;
  observe?: () => boolean;
  replyStyle?: ReplyStyle;
  capture: () => Effect.Effect<ScreenAskImage, Error>;
  encode: (image: ScreenAskImage, history: ScreenFrameHistory) => { jpeg: string; size: AssistantImageSize };
  prepare?: () => Effect.Effect<void>;
  step: (
    prompt: string,
    image: string | undefined,
    drawing?: ScreenInkProgress,
  ) => Effect.Effect<ScreenAssistantAnswer, Error>;
  preview: (spot: Point | null) => void;
  publish: (view: ScreenAssistantView, prepare?: boolean) => void;
  dispose: () => void;
}

interface QueuedRequest extends AssistantRequest {
  utteranceId?: number;
  annotation: ScreenAnnotation | null;
  replyRequest: ReplyRequest | null;
  pointer: Point | null;
}

interface StepImage {
  jpeg: string;
  size: AssistantImageSize;
  tiles: ScreenTiles | undefined;
  regions: ReturnType<typeof replyRegions>;
  panel: ReturnType<AnnotationSurface["panel"]>;
}

interface PendingInk {
  target: AssistantTarget | null;
  screen: boolean;
  marks: ScreenInkMark[];
  retitled?: boolean;
  preview?: (Pick<ScreenReplyPreview, "reply"> & ReplyLayout) | null;
}

interface TrackedPointer {
  window: AssistantTarget;
  tracker: ScreenTargetTracker;
  mark: ScreenInkMark;
  button?: string;
}

interface PointQuestion {
  request: string;
  question: string;
  annotation: ScreenAnnotation;
  window: AssistantTarget | null;
}

interface SentInput {
  target: AssistantTarget;
  tiles: ScreenTiles;
}

interface GlideDrawing {
  target: AssistantTarget;
  summaries: string[];
  checks: ReturnType<typeof visualCheck>[];
  visibleItems: ((frame: ScreenAskImage) => number)[];
  inputs: number;
}

interface DrawnPart {
  target: AssistantTarget;
  summary: string;
  edits: readonly CanvasEdit[];
  inputs: number;
  tiles: ScreenTiles;
}

interface LocalInput {
  actions: AssistantAction[];
  button?: ScreenButton;
  visibleEffect?: string;
}

interface PendingAction {
  requestId: string;
  plan: AssistantPlan;
  target: AssistantTarget;
  buttons: readonly (ScreenButton | undefined)[];
  expires: number;
  unchanged?: ReturnType<typeof visualCheck>;
  seen?: Pick<StepImage, "panel"> & { tiles: ScreenTiles };
}

interface ApprovalSpeech {
  words: string;
  fiber: Fiber.Fiber<void> | null;
}

const APPROVAL_MS = 60_000;
const REPEATED_APPROVAL_MS = 10_000;
const STOP_WORDS =
  /^(?:stop|stop now|stop (?:drawing|playing|watching|working)|cancel task|pause task|stop everything|cancel all)$/u;
const CORRECTION_START = /^(?:actually|instead|correction|scratch that|no|wait|stop)[,.!]?\s+/iu;
const CORRECTION = /^(?:actually|instead|correction|scratch that|no,|wait,|stop,)(?:[,.!]?\s|$)/u;
const MAX_STEPS = 48;
const EDITOR_LETTER_WIDTH = 10;
const WINDOW_RECOVERIES = 2;
const WINDOW_CHANGED =
  "The screen or the front window changed before Glide finished the last step. Some input of that step may have been sent. Inspect this fresh picture and continue the request. If the right window is not in front, focus its app yourself.";
const INPUT_REFUSED =
  "The computer did not accept the last step. Some input of that step may have been sent. Inspect this fresh picture and continue the request with another safe method. Do not repeat input that already had its effect.";
const STEP_TITLE = 56;
const WINDOW_FOCUS_MS = 700;
const MIXED_APPROVAL =
  "Glide sent no input. Your last step mixed an action that needs approval with other input. First send only the preparation with mode continue and without that action. Then use mode confirm with only the final action and its summary.";
const UNMARKED_STEP =
  "Glide sent no input. The request has a final action that needs approval, and your last step did not say if it does that action. If the step only prepares it, answer again with mode continue and preparation:true. If the step does it, use mode confirm with only that action and its summary.";
const APPROVED_WINDOW_CHANGED =
  "The user approved the last step, but the content of the window changed before that, so Glide sent nothing. Inspect this fresh picture. If the same step is still right, use mode confirm again.";
const APPROVED_CHANGE_LIMIT = 0.03;
const DRAWING_COVERED =
  "Your drawing starts, ends or writes on a button, so Glide drew nothing. Glide only selected the drawing tool, because an empty board hides its welcome buttons then. Inspect this fresh picture and plan the drawing again. Keep the position if the buttons are gone. Otherwise draw in an area without buttons.";
const DRAWN_PART_HIDDEN =
  "Glide drew the first part of your drawing while you were writing it. The rest is not drawn, because it is outside the window, on a button, or the picture changed there. Inspect this fresh picture and draw only the missing parts.";
const DRAWING_STOPPED =
  "Glide drew only a part of the drawing. In one short sentence, say what is drawn now and ask the user if you should draw the rest. No more inputs.";
const DRAWING_REPAIRS = 1;
const WATCH_SAMPLE_MS = 550;
const EFFECT_WAITS_MS = [0, 150, 250, 300];
const RESULT_WAITS_MS = [0, 40, 80, 160, 240, 480];
const UNDO_SETTLE_MS = 60;
const BUTTON_WAITS_MS = [0, 150, 250];
const MAX_WITHOUT_EFFECT = 3;
const SPEECH_RESTARTS = 2;
const NO_EFFECT =
  "The window looks exactly the same as before that input, so the input probably had no effect. Do not repeat the same input. If it needed a visible effect, use another method, another target or another key.";
const STILL_NO_EFFECT =
  "The last inputs did not change the window. In one short sentence, say what you tried and ask the user how to proceed. No more inputs.";
const FIRST_WATCH_SAMPLE_MS = 90;
const UNCHANGED_SAMPLES = 20;
const initialView = (): ScreenAssistantView => ({
  busy: false,
  title: "",
  model: "",
  reply: null,
  marks: [],
  error: null,
  confirmation: null,
});

const failed = () => new Error(sourceText("error.computerUse.assistantFailed"));
const windowChanged = () => new Error(sourceText("error.computerUse.changed"));
const stoppedByUser = () => new Error(sourceText("error.computerUse.stoppedByUser"));

const LABEL_INPUTS_BEFORE_TEXT = 3;
const MAX_LABEL_RESTARTS = 2;

function withoutTeardownWait<A, E>(work: Effect.Effect<A, E>): Effect.Effect<A, E> {
  return Effect.uninterruptibleMask((restore) =>
    Effect.forkDetach(work, { startImmediately: true, uninterruptible: false }).pipe(
      Effect.flatMap((fiber) =>
        restore(Fiber.join(fiber)).pipe(Effect.onInterrupt(() => Effect.sync(() => fiber.interruptUnsafe()))),
      ),
    ),
  );
}

function overlayCanvas({ width, height }: AssistantImageSize) {
  const longSide = Math.round((10 * Math.max(width, height)) / Math.min(width, height)) * 100;
  return width >= height ? { width: longSide, height: 1000 } : { width: 1000, height: longSide };
}

function approvedSubject(action: AssistantAction | undefined): string | undefined {
  if (action?.kind === "menu") return action.path.at(-1);
  return action?.kind === "open" ? new URL(action.url).hostname : undefined;
}

function approvalText(summary: string, subject: string | undefined): string {
  if (!subject || summary.toLowerCase().includes(subject.toLowerCase())) return summary;
  const name = redactSecrets(subject.charAt(0).toUpperCase() + subject.slice(1)).slice(0, 80);
  return `${name}: ${summary}`.slice(0, 300);
}

const GRID = { width: 1000, height: 1000 };

function windowPixels(
  { display }: Pick<AnnotationSurface, "display">,
  { bounds }: Pick<AssistantTarget, "bounds">,
  { width, height }: AssistantImageSize,
) {
  const horizontal = (x: number) => Math.round(Math.max(0, Math.min(width, ((x - display.x) * width) / display.width)));
  const vertical = (y: number) =>
    Math.round(Math.max(0, Math.min(height, ((y - display.y) * height) / display.height)));
  return {
    x: horizontal(bounds.x),
    y: vertical(bounds.y),
    x2: horizontal(bounds.x + bounds.width),
    y2: vertical(bounds.y + bounds.height),
  };
}

function visibleRegion({ display, panel }: AnnotationSurface, { bounds }: AssistantTarget, region: ScreenRegion) {
  const { x, y } = gridToDesktop(display, region);
  const { x: right, y: bottom } = gridToDesktop(display, { x: region.x2, y: region.y2 });
  if (x < bounds.x || y < bounds.y || right > bounds.x + bounds.width || bottom > bounds.y + bounds.height)
    return false;
  const mask = panel();
  return !mask || x >= mask.x + mask.width || y >= mask.y + mask.height || right <= mask.x || bottom <= mask.y;
}

function renderPlan(
  style: ReplyStyle,
  view: ScreenAssistantView,
  plan: PlacedPlan,
  showPointer = true,
): ScreenAssistantView {
  const marks = new Map((plan.clear ? [] : view.marks).map((mark) => [mark.id, mark]));
  for (const id of plan.remove ?? []) marks.delete(id);
  const pointer = showPointer && plan.marks?.findLast((mark) => mark.kind === "pointer");
  if (pointer || plan.actions) {
    for (const [id, mark] of marks) if (mark.kind === "pointer") marks.delete(id);
  }
  for (const mark of plan.marks ?? []) {
    if (mark.kind !== "pointer") marks.set(mark.id, mark);
    else if (mark === pointer && !plan.actions)
      marks.set(mark.id, { id: mark.id, kind: mark.kind, x: mark.x, y: mark.y });
  }
  const visible = [...marks.values()].slice(-SCREEN_INK_LIMIT);
  return {
    ...view,
    title: plan.title ?? view.title,
    marks: visible,
    reply: placedReply(view, plan, visible, style),
  };
}

function stepTitle({ title, summary = "" }: Pick<AssistantPlan, "title" | "summary">): string {
  const words = [
    ...redactSecrets(title ?? summary)
      .trim()
      .replace(/[.\s]+$/u, ""),
  ];
  return words.length > STEP_TITLE
    ? `${words
        .slice(0, STEP_TITLE - 1)
        .join("")
        .trimEnd()}…`
    : words.join("");
}

function phrase(text: string): string {
  return text
    .toLowerCase()
    .replace(/[.,!?]+$/gu, "")
    .trim();
}

function undoes(text: string): boolean {
  const steps = localCommand(text, { answering: false, previous: null });
  return steps?.length === 1 && steps[0]?.kind === "edit" && steps[0].name === "undo";
}

function opensOnePage(plan: AssistantPlan): boolean {
  return (
    (plan.mode === "continue" || plan.mode === "done" || plan.mode === "confirm") &&
    plan.actions?.length === 1 &&
    plan.actions[0]?.kind === "open"
  );
}

function changesWindow({ kind }: AssistantAction): boolean {
  return kind !== "launch" && kind !== "focus" && kind !== "open" && kind !== "wait";
}

function buttonsUnder(
  found: readonly ScreenButton[],
  plan: AssistantPlan,
  labels: readonly string[],
  display: AnnotationSurface["display"],
) {
  const actions = plan.actions ?? [];
  const ends: AssistantAction[] = plan.edits
    ? actions.flatMap((action) =>
        action.kind === "drag"
          ? [
              { kind: "click", x: action.x, y: action.y },
              { kind: "click", x: action.x2, y: action.y2 },
            ]
          : [],
      )
    : [];
  const bound = bindButtons(found, actions, labels, display);
  const editEndButtons = bindButtons(found, ends, [], display);
  const free = !!bound && !!editEndButtons && ![...bound, ...editEndButtons].some(Boolean);
  return { bound, editEndButtons, ends, free };
}

function drawnPart(summary: string): string {
  return `Glide already drew the first part of your drawing while you were writing it${summary ? `: ${redactSecrets(summary)}` : ""}. The end of that answer was not usable. This picture shows what is drawn. Do not draw it again. Draw only the parts that are missing, then finish the request.`;
}

function replyOnly(plan: AssistantPlan): boolean {
  return !plan.actions && !plan.edits && !plan.marks?.length && !plan.clear && !plan.remove?.length;
}

function actionResult(
  actions: readonly AssistantAction[],
  summary: string | undefined,
  changed: boolean,
  app: string | undefined,
  pageOnOtherDisplay: boolean,
): string {
  const pages = actions.flatMap((action) => (action.kind === "open" ? [action.url] : []));
  if (pages.length === actions.length && pageOnOtherDisplay)
    return `Sent ${pages.join(" and ")} to the configured browser. The page opened in a browser window on another display, so it is not in the picture. Do not open the same address again. Say in one short sentence that it is open on their other screen, and that they can move that window to this screen for you to work in it.`;
  if (pages.length === actions.length)
    return `Sent ${pages.join(" and ")} to the configured browser. Do not open the same address again. Say it is open only if the latest picture shows its content, and say that you opened it, not that it was already open. If it still loads, use continue. If it shows an error page, it did not open.`;
  const sent = summary?.replace(/[.\s]+$/u, "");
  const otherApp = actions.some((action) => action.kind === "launch" || action.kind === "focus");
  return `Input sent${sent ? `: ${sent}` : ""}. ${app && !otherApp ? `App: ${redactSecrets(app).slice(0, 64)}. ` : ""}${changed ? "Visible change detected. " : ""}Check the current screen before assuming success.`;
}

export class ScreenAssistant {
  readonly #options: ScreenAssistantOptions;
  readonly #replyStyle: ReplyStyle;
  readonly #observation: ScreenObservation;
  readonly #speech: ScreenSpeech;
  #view = initialView();
  #activity = "";
  #request = "";
  #source: "voice" | "typed" = "typed";
  #memory = "";
  #pendingRequest: { text: string; browser?: string } | null = null;
  #pointQuestion: PointQuestion | null = null;
  #recent: string[] = [];
  #result = "";
  #lastCommand: LocalStep[] | null = null;
  #drawing: GlideDrawing | null = null;
  #unfinished: DrawnPart | null = null;
  #undrawn = "";
  #sentInputs = 0;
  #raise: WindowRaise = { used: false };
  #pending: PendingAction | null = null;
  #expiry: ReturnType<typeof setTimeout> | undefined;
  readonly #sentence = new SpokenSentence(({ text, utteranceId }) => {
    if (this.#closed) return;
    try {
      this.#say(text, true, utteranceId);
    } catch (error) {
      this.#show({ error: error instanceof Error ? error.message : sourceText("error.computerUse.assistantFailed") });
    }
  });
  #approvalSpeech: ApprovalSpeech | null = null;
  #active: Fiber.Fiber<void> | null = null;
  #preparing: Fiber.Fiber<void> | null = null;
  #stopping: Deferred.Deferred<void> | null = null;
  readonly #queue: QueuedRequest[] = [];
  readonly #privateMarks = new WeakSet<ScreenInkMark>();
  #ink: PendingInk | null = null;
  #tracked: TrackedPointer | null = null;
  #approvedAt = 0;
  #approvedWindowChanged = false;
  #userPointer: Point | null = null;
  #cleared = 0;
  #pointerHidden = 0;
  #replyHidden = 0;
  #preview: Point | null = null;
  #canvasCursor = false;
  #suppressPreview = false;
  #target: AssistantTarget | null = null;
  #watching = false;
  #pace: { intervalMs: number; changed: Deferred.Deferred<void> } | null = null;
  #updates = "";
  #steer: "closed" | "update" | "replace" = "closed";
  #restarts = 0;
  #sourceBeforeUpdate: "voice" | "typed" | null = null;
  #following = false;
  #revision = 0;
  #closed = false;

  constructor(options: ScreenAssistantOptions) {
    this.#options = options;
    this.#replyStyle = options.replyStyle ?? DEFAULT_REPLY_STYLE;
    this.#speech = new ScreenSpeech(options);
    this.#observation = new ScreenObservation({
      allowed: () =>
        !this.#closed && !this.#stopping && options.sharing() && options.desktop.available() && !!options.observe?.(),
      front: () => options.desktop.front(),
      capture: options.capture,
      panel: options.surface.panel,
      tracking: () => !!this.#tracked,
      changedFrame: (target, image) => this.#locatePointer(target, image),
      changedWindow: (window) => {
        this.#speech.changedWindow(window);
        if (this.#tracked && (!window || !sameAssistantWindow(this.#tracked.window, window))) this.#hidePointer();
        const ink = this.#ink;
        if (ink?.target && (!window || !sameAssistantWindow(ink.target, window))) {
          if (window && !ink.marks.length && retitledWindow(ink.target, window)) ink.retitled = true;
          else {
            this.#ink = null;
            this.#show({});
          }
        }
        if (this.#preview && this.#target && (!window || !sameAssistantWindow(this.#target, window))) {
          this.#suppressPreview = true;
          this.#previewAt(null);
        }
      },
    });
  }

  get usesCanvasCursor(): boolean {
    return this.#canvasCursor;
  }

  #show(change: Partial<ScreenAssistantView>): void {
    this.#view = { ...this.#view, ...change, queued: this.#queue.length };
    const position = this.#view.reply?.position;
    if (position?.kind === "mark" && !this.#view.marks.some((mark) => mark.id === position.id))
      this.#view.reply = placedReply(this.#view, { mode: "done" }, this.#view.marks, this.#replyStyle);
    if (this.#tracked && !this.#view.marks.includes(this.#tracked.mark)) {
      this.#tracked.tracker.dispose();
      this.#tracked = null;
    }
    if (this.#closed) return;
    if (this.#ink && (!this.#view.busy || this.#view.error || this.#ink.screen !== this.#options.sharing()))
      this.#ink = null;
    const ink = this.#ink;
    const next =
      ink && (ink.marks.length || ink.preview)
        ? renderPlan(this.#replyStyle, this.#view, { mode: "done", marks: ink.marks, ...ink.preview })
        : this.#view;
    this.#options.publish(next.busy && !next.title && this.#activity ? { ...next, title: this.#activity } : next);
  }

  #previewAt(spot: Point | null): void {
    const next =
      spot && !this.#suppressPreview && this.#options.sharing() && visiblePoint(this.#options.surface, spot)
        ? { x: spot.x, y: spot.y }
        : null;
    if (next?.x === this.#preview?.x && next?.y === this.#preview?.y) return;
    this.#preview = next;
    if (!this.#closed) this.#options.preview(next);
  }

  #locatePointer(window: AssistantTarget, frame: ScreenAskImage): Point | null {
    const current = this.#tracked;
    if (!current) return null;
    const { surface, desktop, observe, sharing } = this.#options;
    const point =
      sharing() && observe?.() && desktop.available() && sameAssistantWindow(window, current.window)
        ? current.tracker.locate(frame)
        : null;
    if (!point || !visiblePoint(surface, point) || !desktop.containsPoints([{ kind: "click", ...point }], window)) {
      this.#hidePointer();
      return null;
    }
    const before = current.mark;
    if (before.x !== point.x || before.y !== point.y) {
      current.mark = { ...before, ...point };
      this.#show({ marks: this.#view.marks.map((mark) => (mark === before ? current.mark : mark)) });
    }
    return point;
  }

  #hidePointer(): void {
    const marks = this.#view.marks.filter((mark) => mark.kind !== "pointer");
    if (marks.length !== this.#view.marks.length) this.#show({ marks });
  }

  #forgetApproval(): void {
    this.#pending = null;
    clearTimeout(this.#expiry);
    this.#expiry = undefined;
    this.#forgetApprovalSpeech();
  }

  #forgetApprovalSpeech(): void {
    const fiber = this.#approvalSpeech?.fiber;
    this.#approvalSpeech = null;
    if (fiber) Effect.runFork(Fiber.interrupt(fiber));
  }

  #dismissPointQuestion(): void {
    if (!this.#pointQuestion) return;
    this.#pointQuestion = null;
    this.#show({ reply: null });
  }

  #record(text: string): void {
    this.#recent = [...this.#recent, text.slice(0, 600)].slice(-8);
  }

  prepareOverlay(): void {
    if (!this.#closed) this.#options.publish(this.#view, true);
  }

  command(command: ScreenAssistantCommand): void {
    if (this.#closed) return;
    if (command.kind === "speech") {
      this.#sentence.signal(command);
      if (command.phase === "cancel")
        logger.info("Glide dropped a recording without words.", { utteranceId: command.utteranceId });
      if (!this.#stopping) {
        this.#speech.signal(command, !this.#active && !this.#pending);
        if (command.phase === "end" && this.#options.sharing()) this.#observation.refresh();
      }
      return;
    }
    if (command.kind === "prepare") {
      this.#observation.start();
      this.prepareOverlay();
      if (this.#options.prepare && !this.#preparing && !this.#active && !this.#stopping) {
        const fiber = Effect.runFork(this.#options.prepare());
        this.#preparing = fiber;
        fiber.addObserver(() => {
          if (this.#preparing === fiber) this.#preparing = null;
        });
      }
      return;
    }
    if (command.kind === "clearQueue") {
      this.#queue.length = 0;
      this.#show({});
      return;
    }
    if (command.kind === "clear") {
      this.#cleared++;
      this.#ink = null;
      this.#pointQuestion = null;
      this.#suppressPreview = true;
      this.#previewAt(null);
      this.#show({ reply: null, marks: [], error: null });
      return;
    }
    if (command.kind !== "say") {
      this.#decide(command.requestId, command.kind === "accept");
      return;
    }
    if (!command.voice) {
      this.#say(command.text, false);
      return;
    }
    const text = redactSecrets(command.text.trim());
    if (voiceFiller(text, Boolean(this.#pendingRequest || this.#pending))) {
      logger.info("Glide ignored a voice filler.", { chars: text.length });
      this.#sentence.skip(command.utteranceId);
      if (command.utteranceId !== undefined) this.#speech.forget(command.utteranceId);
      return;
    }
    if (STOP_WORDS.test(phrase(text)) || closesTalk(text, true)) {
      this.#say(text, true, command.utteranceId, this.#sentence.drop());
      return;
    }
    if (CORRECTION.test(phrase(text))) this.#sentence.drop();
    const canWait = !this.#pending && this.#queue.length < SCREEN_ASSISTANT_QUEUE_LIMIT;
    const speech = this.#sentence.hear({ text, utteranceId: command.utteranceId }, canWait);
    if (speech) this.#say(speech.text, true, speech.utteranceId);
    else logger.info("Glide waits for the end of a sentence.", { chars: text.length });
  }

  #repeatsApproval(text: string): boolean {
    const step = Date.now() - this.#approvedAt < REPEATED_APPROVAL_MS ? "send" : "";
    return approvalAnswer(text, step, true) === "yes";
  }

  #say(spoken: string, voice: boolean, utteranceId?: number, unfinished = false): void {
    const surface = this.#speech.surface(utteranceId);
    const text = redactSecrets(spoken.trim());
    const words = phrase(text);
    if (/^(?:clear|cancel) (?:the )?(?:queue|waiting requests)$/u.test(words)) {
      this.command({ kind: "clearQueue" });
      return;
    }
    if (STOP_WORDS.test(words)) {
      Effect.runFork(this.stop());
      return;
    }
    if (this.#pace) {
      const rate = /^(?:faster|go faster|speed up|double (?:the )?speed)$/u.test(words)
        ? 0.5
        : /^(?:slower|go slower|slow down|half (?:the )?speed)$/u.test(words)
          ? 2
          : 1;
      if (rate !== 1) {
        this.#pace.intervalMs = Math.max(100, Math.min(10_000, this.#pace.intervalMs * rate));
        Deferred.doneUnsafe(this.#pace.changed, Effect.void);
        this.#pace.changed = Deferred.makeUnsafe();
        return;
      }
    }
    const answer = this.#pending ? approvalAnswer(text, this.#view.confirmation?.text ?? "", voice) : null;
    if (this.#pending && answer) {
      logger.info("Glide received an answer to a confirmation.", { answer, voice });
      this.#decide(this.#pending.requestId, answer === "yes");
      return;
    }
    if (
      /^(?:(?:clear|remove|hide) (?:the |all )?(?:overlay|annotations|drawings|labels|marks|points|dots)|get rid of (?:it|that))$/u.test(
        overlayCue(text),
      )
    ) {
      this.command({ kind: "clear" });
      return;
    }
    if (/^(?:hide|remove|dismiss) (?:the |your )?(?:cursor|pointer)$/u.test(overlayCue(text))) {
      this.#pointerHidden++;
      if (this.#pointQuestion?.annotation.kind === "pointer") this.#dismissPointQuestion();
      this.#suppressPreview = true;
      this.#previewAt(null);
      this.#hidePointer();
      return;
    }
    if (
      /^(?:hide|clear|remove|dismiss) (?:the |your )?(?:reply|answer|response|reply bubble)$/u.test(overlayCue(text))
    ) {
      this.#replyHidden++;
      if (this.#ink) this.#ink.preview = null;
      this.#pointQuestion = null;
      this.#show({ reply: null, error: null });
      return;
    }
    if (/^(?:undo|erase|remove|clear) (?:the )?last (?:annotation|mark|drawing|point)$/u.test(overlayCue(text))) {
      if (this.#ink?.marks.length) {
        this.#cleared++;
        this.#ink = null;
        this.#show({});
        return;
      }
      const last = this.#view.marks.findLast((mark) => mark.kind !== "pointer");
      this.#show({ marks: this.#view.marks.filter((mark) => mark !== last), error: null });
      return;
    }
    if (this.#view.busy && this.#repeatsApproval(text)) {
      logger.info("Glide ignored a repeated approval.", { voice });
      return;
    }
    if (this.#pointQuestion && /^(?:no|never mind|nevermind|cancel|scratch that)$/u.test(words)) {
      this.#dismissPointQuestion();
      return;
    }
    const occupied = unfinished || this.#view.busy || Boolean(this.#pending);
    if (closesTalk(text, occupied)) {
      logger.info("Glide closed the talk without a model decision.", { busy: occupied, voice });
      this.#replyHidden++;
      this.#pendingRequest = null;
      this.#pointQuestion = null;
      this.#show({ reply: null, error: null });
      if (occupied) Effect.runFork(this.stop());
      return;
    }
    const correction = CORRECTION.test(words);
    const sharing = this.#options.sharing();
    const replyRequest = readReplyRequest(text, surface);
    const subject = replyRequest?.kind === "answer" ? (replyRequest.text ?? text) : text;
    const annotation = screenAnnotation(subject, surface, {
      sharing,
      control: sharing && this.#options.desktop.available(),
    });
    const request: QueuedRequest = {
      text,
      source: voice ? "voice" : "typed",
      ...(utteranceId !== undefined ? { utteranceId } : {}),
      annotation,
      replyRequest,
      pointer: sharing && refersToPointer(text) ? pointerSpot(surface) : null,
    };
    logger.info("Glide received a request.", {
      source: request.source,
      chars: text.length,
      busy: this.#view.busy,
      queued: this.#queue.length,
      correction,
      ...(logsRequestText ? { text: redactSecrets(text) } : {}),
    });
    if ((this.#view.busy || this.#pending) && !correction && !this.#watching) {
      if (!this.#pending && this.#queue.length >= SCREEN_ASSISTANT_QUEUE_LIMIT)
        throw new Error(sourceText("error.computerUse.queueFull"));
      if (voice) {
        const heard = quickReply(text, null, () => this.#options.translate("agent.screenAsk.live.heard"));
        if (heard?.reply) {
          this.#localOverlay(heard);
          return;
        }
      }
      if (this.#pending) {
        this.#judgeApproval(this.#pending, request);
        return;
      }
      this.#queue.push(request);
      if (!voice || !this.#bargeIn(request)) this.#show({});
      return;
    }
    if (correction || this.#watching) {
      this.#following = false;
      this.#dismissPointQuestion();
    }
    if (this.#view.busy || this.#pending) {
      this.#revise(request, correction);
      return;
    }
    this.#activity = this.#status(request);
    this.#target = null;
    if (this.#stopping) {
      this.#start(Deferred.await(this.#stopping).pipe(Effect.andThen(() => this.#begin(request) ?? Effect.void)));
      return;
    }
    const task = this.#begin(request);
    if (task) this.#start(task);
  }

  #judgeApproval(pending: PendingAction, request: QueuedRequest): void {
    const words = [this.#approvalSpeech?.words, request.text].filter(Boolean).join("\n").slice(-SCREEN_ASSISTANT_TEXT);
    this.#forgetApprovalSpeech();
    const speech: ApprovalSpeech = { words, fiber: null };
    this.#approvalSpeech = speech;
    const judged = this.#step(approvalPrompt(this.#view.confirmation?.text ?? "", words), undefined).pipe(
      Effect.result,
      Effect.flatMap((answer) =>
        Effect.sync(() => {
          if (this.#pending !== pending || this.#approvalSpeech !== speech) return;
          this.#approvalSpeech = null;
          const decision = Result.isSuccess(answer) ? approvalDecision(answer.success.text) : null;
          logger.info("Glide read speech during a confirmation.", { decision, chars: words.length });
          if (decision === "approve" || decision === "refuse") this.#decide(pending.requestId, decision === "approve");
          else if (decision === "continue") this.#revise({ ...request, text: words }, false);
          else if (!decision) this.#show({ title: this.#options.translate("agent.screenAsk.sayYesOrNo") });
        }),
      ),
    );
    speech.fiber = Effect.runFork(judged);
  }

  #revise(request: QueuedRequest, correction: boolean): void {
    const { text, utteranceId, replyRequest = null } = request;
    const surface = this.#speech.surface(utteranceId);
    this.#activity = this.#status(request);
    this.#queue.length = 0;
    if (this.#pending)
      this.#result = `The user did not approve this step. Nothing was sent: ${this.#pending.plan.summary}`;
    this.#forgetApproval();
    this.#source = request.source;
    if (correction) {
      const replacement = text.replace(CORRECTION_START, "");
      const local =
        this.#requestedReply(replyRequest) ??
        localShapes(replacement, surface, this.#view.marks) ??
        quickReply(replacement, this.#view.reply);
      if (local) {
        this.#watching = false;
        this.#updates = "";
        this.#pendingRequest = null;
        this.#start(Effect.void, local);
        return;
      }
    }
    if (request.annotation) {
      this.#watching = false;
      this.#updates = "";
      this.#start(this.#annotate(text, request.annotation, undefined, utteranceId, replyRequest));
      return;
    }
    if (request.pointer) this.#userPointer = request.pointer;
    this.#updates = [this.#updates, text].filter(Boolean).join("\n").slice(-SCREEN_ASSISTANT_TEXT);
    this.#start(this.#recovered(this.#loop(this.#updates, false, utteranceId, replyRequest)));
  }

  #bargeIn(request: QueuedRequest): boolean {
    if (this.#steer === "closed" || this.#pending || this.#following) return false;
    const undo = (this.#drawing || this.#unfinished) && undoes(request.text);
    if (undo || (this.#steer === "replace" && this.#queue.length === 1 && this.#steers(request))) {
      this.#queue.length = 0;
      this.#activity = this.#status(request);
      this.#start(this.#begin(request) ?? Effect.void);
      logger.info("Glide replaces its work with new speech.", { undo: !!undo });
      return true;
    }
    if (this.#steer !== "update" || this.#restarts >= SPEECH_RESTARTS) return false;
    const update = this.#takeSpeech();
    if (!update) return false;
    this.#restarts++;
    this.#activity = this.#status(request);
    logger.info("Glide uses new speech at once.", { restarts: this.#restarts, chars: update.length });
    this.#start(this.#recovered(this.#loop(update)));
    return true;
  }

  #steers({ text, source, annotation, replyRequest }: QueuedRequest): boolean {
    return (
      source === "voice" &&
      !annotation &&
      !replyRequest &&
      !pointerClick(text) &&
      !(clickInstruction(text) && clickInstruction(this.#request)) &&
      !localCommand(text, { answering: false, previous: this.#lastCommand }) &&
      !localShapes(text, this.#options.surface, this.#view.marks) &&
      !quickReply(text, this.#view.reply)
    );
  }

  #takeSpeech(): string | null {
    const taken: QueuedRequest[] = [];
    let length = this.#updates.length;
    for (const request of this.#queue) {
      if (saidForLater(request.text)) continue;
      length += request.text.length + 1;
      if (!this.#steers(request) || length > SCREEN_ASSISTANT_TEXT) break;
      taken.push(request);
    }
    if (!taken.length) return null;
    const waiting = this.#queue.filter((request) => !taken.includes(request));
    this.#queue.length = 0;
    this.#queue.push(...waiting);
    this.#userPointer = taken.findLast((request) => request.pointer)?.pointer ?? this.#userPointer;
    this.#sourceBeforeUpdate ??= this.#source;
    this.#source = "voice";
    this.#updates = [this.#updates, ...taken.map((request) => request.text)].filter(Boolean).join("\n");
    return this.#updates;
  }

  #status({ text, annotation }: QueuedRequest) {
    const { translate, sharing } = this.#options;
    if (annotation?.question && sharing()) return translate("agent.screenAsk.live.checking");
    if (sharing() && (annotation?.target === "locate" || clickInstruction(text)))
      return translate("agent.screenAsk.live.finding");
    if (drawingOnly(text) || (!sharing() && /\b(?:draw|sketch|annotate)\b/iu.test(text)))
      return translate("agent.screenAsk.live.drawing");
    return translate("conversation.voice.phase.thinking");
  }

  #forgetUpdate(): void {
    if (this.#sourceBeforeUpdate) this.#source = this.#sourceBeforeUpdate;
    this.#sourceBeforeUpdate = null;
  }

  #localOverlay(overlay: AssistantPlan, view = this.#view) {
    if (overlay.reply !== undefined) this.#pointQuestion = null;
    const next = renderPlan(this.#replyStyle, { ...view, error: null }, overlay);
    if (!this.#options.sharing()) {
      for (const mark of overlay.marks ?? []) {
        const visible = next.marks.find((entry) => entry.id === mark.id);
        if (visible) this.#privateMarks.add(visible);
      }
    }
    this.#show(next);
  }

  #requestedReply(request: ReplyRequest | null): AssistantPlan | null {
    if (!request || request.kind === "answer" || (request.kind === "move" && !this.#view.reply)) return null;
    const replyPosition = replyLocation(request, this.#view.marks);
    if (!replyPosition && request.location !== "auto") return null;
    return {
      mode: "done",
      ...(replyPosition ? { replyPosition } : {}),
      ...(request.text ? { reply: request.text } : {}),
    };
  }

  #begin({ text, source, annotation, utteranceId, replyRequest, pointer }: QueuedRequest) {
    this.#approvedWindowChanged = false;
    this.#observation.start();
    this.#watching = false;
    this.#updates = "";
    this.#steer = "closed";
    this.#restarts = 0;
    this.#sourceBeforeUpdate = null;
    const previous = this.#lastCommand;
    this.#lastCommand = null;
    const drawing = this.#drawing;
    const unfinished = this.#unfinished;
    this.#drawing = null;
    this.#unfinished = null;
    if (replyRequest && replyRequest.kind !== "answer") {
      const local = this.#requestedReply(replyRequest);
      if (local) {
        this.#localOverlay(local);
        return null;
      }
      return Effect.fail(new Error(sourceText("error.computerUse.markPosition")));
    }
    this.#userPointer = pointerClick(text) && this.#tracked ? null : pointer;
    if (pointerClick(text) && !this.#userPointer) {
      if (!this.#tracked) return Effect.fail(windowChanged());
      if (this.#tracked.button) return this.#clickPointer(this.#tracked, text);
      this.#target = this.#tracked.window;
      this.#following = false;
    }
    if (this.#following && source === "voice") {
      if (annotation) return this.#annotate(text, annotation, undefined, utteranceId, replyRequest);
      this.#source = source;
      let update = text;
      while (this.#queue[0]?.source === "voice" && !this.#queue[0].annotation && !this.#queue[0].replyRequest) {
        const joined = `${update}\n${this.#queue[0].text}`;
        if (joined.length > SCREEN_ASSISTANT_TEXT) break;
        update = joined;
        this.#queue.shift();
      }
      if (update !== text) this.#show({});
      return this.#recovered(this.#loop(update, false, utteranceId, replyRequest));
    }
    this.#following = false;
    const question = this.#pointQuestion;
    const overlay =
      (!question && !this.#pendingRequest ? localShapes(text, this.#options.surface, this.#view.marks) : null) ??
      quickReply(
        text,
        (this.#pendingRequest || question) && !/\bthe (?:text|reply)\b/iu.test(text) ? null : this.#view.reply,
        source === "voice" ? () => this.#options.translate("agent.screenAsk.live.heard") : undefined,
      );
    if (overlay) {
      this.#localOverlay(overlay);
      return null;
    }
    this.#dismissPointQuestion();
    const control = this.#options.sharing() && this.#options.desktop.available();
    if (annotation) {
      this.#source = source;
      return this.#annotate(text, annotation, undefined, utteranceId, replyRequest);
    }
    const answering = !!this.#pendingRequest || !!question;
    const command = control ? localCommand(text, { answering, previous }) : null;
    if (question && !command && !clickInstruction(text)) return this.#annotate(text, question.annotation, question);
    if (this.#request) {
      this.#record(`User: ${this.#request}`);
      if (this.#view.reply) this.#record(`Assistant: ${this.#view.reply.text}`);
    }
    this.#source = source;
    this.#request = text;
    this.#result = "";
    const planned = this.#loop(null, false, utteranceId, replyRequest);
    if (command) {
      const undo = command.length === 1 && command[0]?.kind === "edit" && command[0].name === "undo";
      const driven =
        undo && (drawing || unfinished) ? this.#undoDrawing({ drawing, unfinished }, command) : this.#drive(command);
      const opens = !answering && command.every(({ kind }) => kind === "app") ? menuCommand(text) : null;
      const fallback = opens ? this.#driveMenu(opens, planned) : planned;
      return this.#recovered(driven.pipe(Effect.flatMap((done) => (done ? Effect.void : fallback))));
    }
    this.#watching = /^(?:watch|monitor|follow the action)\b/iu.test(text);
    const named = control && !answering ? menuCommand(text) : null;
    return this.#recovered(named ? this.#driveMenu(named, planned) : planned);
  }

  #decide(requestId: string, approved: boolean): void {
    const pending = this.#pending;
    if (!pending || pending.requestId !== requestId) return;
    this.#forgetApproval();
    if (!approved || !this.#options.sharing() || pending.expires <= Date.now()) {
      this.#queue.length = 0;
      this.#result = "Cancelled. No action was authorized.";
      this.#show({ busy: false, title: "", confirmation: null });
      return;
    }
    this.#approvedAt = Date.now();
    this.#start(
      this.#recovered(
        this.#approve(pending).pipe(
          Effect.andThen((executed) => {
            if (!executed) return this.#loop(null, false);
            this.#result = `The user approved this exact step. Input sent: ${pending.plan.summary}`;
            this.#record(this.#result);
            return this.#loop(null, true);
          }),
        ),
        true,
      ),
    );
  }

  readonly #approve = Effect.fn("ScreenAssistant.approve")(function* (this: ScreenAssistant, pending: PendingAction) {
    const { unchanged, seen, target } = pending;
    if (unchanged || seen) {
      yield* this.#front(true);
      this.#observation.invalidate();
      const { exact, share } = yield* this.#withFrame((frame) => ({
        exact: !unchanged || unchanged(frame, false),
        share: seen ? this.#changedShare(seen, target, frame) : 0,
      }));
      if (share > APPROVED_CHANGE_LIMIT && !this.#approvedWindowChanged) {
        logger.info("Glide asks again because the window changed before the approval.", { share });
        this.#approvedWindowChanged = true;
        this.#result = APPROVED_WINDOW_CHANGED;
        return false;
      }
      if (!exact) return yield* Effect.fail(windowChanged());
    }
    this.#approvedWindowChanged = false;
    yield* this.#execute(pending.plan, target, { confirmed: true, buttons: pending.buttons });
    return true;
  });

  #changedShare(
    { tiles, panel }: NonNullable<PendingAction["seen"]>,
    target: AssistantTarget,
    frame: ScreenAskImage,
  ): number {
    const { surface } = this.#options;
    const hidden = [panel, surface.panel()].flatMap((bounds) =>
      bounds ? [windowPixels(surface, { bounds }, GRID)] : [],
    );
    return changedShare(tiles, screenTiles(frame), windowPixels(surface, target, GRID), hidden);
  }

  #recovered(task: Effect.Effect<void, Error>, verify = false, left = WINDOW_RECOVERIES): Effect.Effect<void, Error> {
    return task.pipe(
      Effect.catch((error) => {
        const refused = error instanceof DriverRefusal;
        if (
          left <= 0 ||
          !(refused || error.message === sourceText("error.computerUse.changed")) ||
          this.#pending ||
          !this.#options.sharing() ||
          this.#options.desktop.stopped()
        )
          return Effect.fail(error);
        logger.info("Glide looks again after an interrupted step.", { left, refused });
        this.#target = null;
        this.#previewAt(null);
        this.#observation.invalidate();
        this.#result = `${refused ? INPUT_REFUSED : WINDOW_CHANGED}${this.#undrawn}`;
        return this.#recovered(this.#loop(this.#updates || null, verify), verify, left - 1);
      }),
    );
  }

  #start(task: Effect.Effect<void, Error>, replacement?: AssistantPlan): void {
    this.#pace = null;
    this.#steer = "closed";
    this.#previewAt(null);
    this.#suppressPreview = false;
    this.#ink = null;
    this.#undrawn = "";
    this.#raise = { used: false };
    const revision = ++this.#revision;
    const before = this.#active;
    const active = { ...this.#view, busy: true, error: null, confirmation: null, title: "" };
    if (replacement) this.#localOverlay(replacement, active);
    else this.#show(active);
    const work = this.#drain(task, revision);
    const run = before ? Fiber.interrupt(before).pipe(Effect.andThen(work)) : work;
    const fiber = Effect.runFork(
      run.pipe(
        Effect.catchCause((cause) =>
          Effect.sync(() => {
            if (revision !== this.#revision || Cause.hasInterruptsOnly(cause)) return;
            const failure = Cause.findError(cause);
            logger.warn("A Glide task failed.", toLogValue(Cause.squash(cause)));
            const { message } = Result.isSuccess(failure) ? publicFailure({ cause: failure.success }) : failed();
            this.#following = false;
            this.#queue.length = 0;
            if (message === sourceText("error.computerUse.noAnswer"))
              this.#localOverlay({ mode: "done", reply: this.#options.translate("error.computerUse.noAnswer") });
            else this.#show({ error: message });
          }),
        ),
        Effect.ensuring(
          Effect.sync(() => {
            if (revision !== this.#revision) return;
            this.#active = null;
            this.#previewAt(null);
            this.#options.desktop.finish();
            this.#pace = null;
            this.#steer = "closed";
            this.#updates = "";
            this.#watching = false;
            if (!this.#pending) this.#target = null;
            this.#show({ busy: false, title: this.#pending ? this.#view.title : "" });
          }),
        ),
      ),
    );
    if (revision === this.#revision && this.#view.busy) this.#active = fiber;
  }

  #step(...input: Parameters<ScreenAssistantOptions["step"]>) {
    return withoutTeardownWait(this.#options.step(...input));
  }

  readonly #drain = Effect.fn("ScreenAssistant.drain")(function* (
    this: ScreenAssistant,
    task: Effect.Effect<void, Error>,
    revision: number,
  ) {
    yield* task;
    while (revision === this.#revision && !this.#pending && this.#queue.length) {
      const request = this.#queue.shift();
      if (!request) return;
      this.#previewAt(null);
      this.#suppressPreview = false;
      this.#activity = this.#status(request);
      this.#show({ title: "" });
      const next = this.#begin(request);
      if (next) yield* next;
    }
  });

  readonly #checkRunning = Effect.suspend(() =>
    this.#options.sharing() && !this.#options.desktop.stopped() ? Effect.void : Effect.fail(stoppedByUser()),
  );

  readonly #front = Effect.fn("ScreenAssistant.front")(function* (this: ScreenAssistant, check: boolean) {
    const current = yield* this.#options.desktop.front();
    if (check && this.#target && (!current || !sameAssistantWindow(this.#target, current)))
      return yield* Effect.fail(windowChanged());
    this.#target = current;
    return current;
  });

  readonly #annotate = Effect.fn("ScreenAssistant.annotate")(function* (
    this: ScreenAssistant,
    text: string,
    annotation: ScreenAnnotation,
    previous?: PointQuestion,
    utteranceId?: number,
    replyRequest?: ReplyRequest | null,
  ) {
    const { surface, desktop, sharing } = this.#options;
    const cleared = this.#cleared;
    const hidden = this.#pointerHidden;
    const replyHidden = this.#replyHidden;
    const target =
      annotation.target === "last" || annotation.target === "pointer"
        ? previousPoint(this.#view.marks, annotation.target)
        : annotation.target;
    let spot = typeof target === "object" ? target : undefined;
    let trackWindow: AssistantTarget | null = null;
    let original: ReturnType<typeof screenTiles> | undefined;
    let trackButton: ScreenButton | undefined;
    if (target === "locate") {
      this.#hidePointer();
      if (!sharing()) return yield* Effect.fail(new Error(sourceText("error.computerUse.findTarget")));
      const window = desktop.available() ? yield* this.#front(true) : null;
      if (annotation.kind === "pointer" && this.#options.observe?.()) trackWindow = window;
      if (previous?.window && (!window || !sameAssistantWindow(previous.window, window)))
        return yield* Effect.fail(windowChanged());
      if (desktop.stopped()) return yield* Effect.fail(stoppedByUser());
      let button: ScreenButton | undefined;
      if (window && annotation.label && !previous) {
        const prepared = this.#speech.controls.take(utteranceId, window, [annotation.label], (point) =>
          visiblePoint(surface, point),
        );
        if (!prepared) return yield* Effect.fail(windowChanged());
        button = prepared[0] ?? namedButton(yield* desktop.buttons(window), annotation.label) ?? undefined;
      }
      if (window && button) {
        if (
          annotation.kind === "pointer" &&
          cleared === this.#cleared &&
          hidden === this.#pointerHidden &&
          !desktop.stopped()
        )
          this.#previewAt(button.center);
        const checked = yield* desktop.checkButton(window, button);
        yield* this.#checkRunning;
        spot = checked.center;
        if (trackWindow && localButtons([checked], [checked.name], (point) => visiblePoint(surface, point)).length)
          trackButton = checked;
      } else {
        const image = yield* this.#withFrame((frame) => {
          if (trackWindow) original = screenTiles(frame);
          return this.#options.encode(frame, new ScreenFrameHistory());
        });
        yield* this.#checkRunning;
        const request = previous?.request ?? text;
        const clarification = previous ? { question: previous.question, answer: text } : undefined;
        const answer = yield* this.#step(pointPrompt(request, image.size, clarification), image.jpeg);
        yield* this.#checkRunning;
        const plan = assistantPlan(redactSecrets(answer.text), image.size, "point");
        if (!plan) return yield* Effect.fail(failed());
        this.#show({ model: answer.model });
        if (plan.mode === "ask" && plan.reply) {
          this.#queue.length = 0;
          if (
            cleared !== this.#cleared ||
            replyHidden !== this.#replyHidden ||
            (annotation.kind === "pointer" && hidden !== this.#pointerHidden)
          )
            return;
          this.#following = false;
          this.#pendingRequest = null;
          this.#pointQuestion = { request, question: plan.reply, annotation, window };
          this.#show(renderPlan(this.#replyStyle, this.#view, { mode: "ask", reply: plan.reply }));
          return;
        }
        if (window) yield* this.#front(true);
        yield* this.#checkRunning;
        const mark = plan.marks?.[0];
        if (mark) {
          spot = { x: mark.x, y: mark.y };
          if (
            annotation.kind === "pointer" &&
            cleared === this.#cleared &&
            hidden === this.#pointerHidden &&
            !desktop.stopped()
          )
            this.#previewAt(spot);
        }
      }
    }
    if (cleared !== this.#cleared) return;
    if (!spot || !visiblePoint(surface, spot))
      return yield* Effect.fail(new Error(sourceText("error.computerUse.markPosition")));
    const marks = pointMarks(annotation, spot, surface.display, randomUUID()).filter(
      (mark) => mark.kind !== "pointer" || hidden === this.#pointerHidden,
    );
    if (annotation.question) {
      if (hidden !== this.#pointerHidden) return;
      return yield* this.#answerAt(text, annotation.question, spot, marks, replyRequest);
    }
    const next = renderPlan(this.#replyStyle, this.#view, { mode: "done", marks });
    if (!sharing()) {
      for (const mark of next.marks) if (marks.some((added) => added.id === mark.id)) this.#privateMarks.add(mark);
    }
    const mark = next.marks.find((entry) => entry.kind === "pointer");
    if (
      trackWindow &&
      mark &&
      hidden === this.#pointerHidden &&
      sharing() &&
      this.#options.observe?.() &&
      desktop.containsPoints([{ kind: "click", x: mark.x, y: mark.y }], trackWindow)
    ) {
      const check = original && visualCheck(original, [[mark]]);
      const tracker = yield* this.#withFrame((frame) => {
        if (check && !check(frame, false)) return false;
        const size = trackButton && {
          width: (trackButton.bounds.width * frame.width) / surface.display.width,
          height: (trackButton.bounds.height * frame.height) / surface.display.height,
        };
        return trackScreenTarget(frame, mark, size);
      });
      if (
        cleared !== this.#cleared ||
        hidden !== this.#pointerHidden ||
        !sharing() ||
        !this.#options.observe?.() ||
        desktop.stopped()
      ) {
        if (tracker) tracker.dispose();
        return;
      }
      if (tracker === false) {
        return yield* Effect.fail(windowChanged());
      }
      if (tracker) {
        this.#tracked = { tracker, mark, window: trackWindow, ...(trackButton ? { button: trackButton.name } : {}) };
        this.#observation.refresh();
      }
    }
    this.#show(next);
  });

  readonly #answerAt = Effect.fn("ScreenAssistant.answerAt")(function* (
    this: ScreenAssistant,
    text: string,
    question: string,
    spot: Point,
    marks: ScreenInkMark[],
    replyRequest?: ReplyRequest | null,
  ) {
    const { sharing, desktop, surface } = this.#options;
    const cleared = this.#cleared;
    const hidden = this.#pointerHidden;
    const replyHidden = this.#replyHidden;
    const requested = replyRequest ? replyLocation(replyRequest, this.#view.marks) : null;
    if (!sharing()) return yield* Effect.fail(new Error(sourceText("error.computerUse.findTarget")));
    const target = desktop.available() ? yield* this.#front(false) : null;
    if (!sharing() || desktop.stopped() || cleared !== this.#cleared || hidden !== this.#pointerHidden) return;
    const ink: PendingInk = { screen: true, target, marks };
    this.#ink = ink;
    this.#previewAt(spot);
    this.#show({});
    const live = () =>
      this.#ink === ink &&
      sharing() &&
      !desktop.stopped() &&
      hidden === this.#pointerHidden &&
      visiblePoint(surface, spot);
    const image = yield* this.#withFrame((frame) => ({
      ...this.#options.encode(frame, new ScreenFrameHistory()),
      regions: replyRegions(frame, surface.display),
    }));
    if (!live()) return;
    if (image.regions && marks.some((mark) => mark.kind === "ring")) {
      const regions = image.regions;
      ink.marks = marks.map((mark) => outlineSelection(surface, mark, regions));
      this.#show({});
    }
    const prompt = assistantPrompt(
      {
        request: question,
        source: this.#source,
        canvas: image.size,
        update: null,
        recent: this.#recent,
        memory: this.#memory,
        result:
          "Answer only about pointerTarget. Give one short sentence, usually 12 words or fewer. Keep the key value or effect. Glide will place the reply. Ask if the target is unclear.",
        front: target?.appName ?? null,
        screen: true,
        control: false,
        pointerTarget: gridToImage(image.size, spot),
        view: this.#view,
      },
      0,
    );
    if (prompt.length > SCREEN_ASSISTANT_PROMPT_LIMIT) return yield* Effect.fail(failed());
    const answer = yield* this.#step(prompt, image.jpeg, {
      size: image.size,
      reply: (preview) => {
        if (!live() || replyHidden !== this.#replyHidden) return;
        if (preview) this.#previewAt(null);
        ink.preview = preview && {
          reply: preview.reply,
          ...screenReplyLayout(preview, image.regions, surface.display, requested, spot),
        };
        this.#show({});
      },
    });
    if (!live()) return;
    const plan = assistantPlan(redactSecrets(answer.text), image.size);
    if (!plan?.reply || (plan.mode !== "done" && plan.mode !== "ask") || plan.actions || plan.edits)
      return yield* Effect.fail(failed());
    if (target) yield* this.#front(true);
    if (!live()) return;
    this.#ink = null;
    const show = replyHidden === this.#replyHidden;
    this.#pendingRequest = show && plan.mode === "ask" ? { text } : null;
    this.#request = text;
    if (plan.mode === "ask") this.#queue.length = 0;
    this.#show(
      renderPlan(
        this.#replyStyle,
        { ...this.#view, model: answer.model },
        {
          mode: plan.mode,
          reply: show ? plan.reply : null,
          ...screenReplyLayout(plan, image.regions, surface.display, requested, spot),
          marks: ink.marks,
        },
      ),
    );
  });

  readonly #clickPointer = Effect.fn("ScreenAssistant.clickPointer")(function* (
    this: ScreenAssistant,
    tracked: TrackedPointer,
    text: string,
  ) {
    const { desktop, sharing, surface, observe } = this.#options;
    const lost = () => {
      if (this.#tracked === tracked) this.#hidePointer();
      return windowChanged();
    };
    if (!sharing() || !observe?.() || !desktop.available() || !tracked.button) return yield* Effect.fail(lost());
    const window = yield* this.#front(false);
    if (!window || !sameAssistantWindow(window, tracked.window)) return yield* Effect.fail(lost());
    const buttons = yield* desktop.buttons(window);
    const [button] = localButtons(buttons, [tracked.button], (point) => visiblePoint(surface, point));
    if (!button || this.#tracked !== tracked || !sharing() || !observe?.() || desktop.stopped())
      return yield* Effect.fail(lost());
    this.#observation.invalidate();
    const point = yield* this.#withFrame((frame) => this.#locatePointer(window, frame));
    if (!point || this.#tracked !== tracked) return yield* Effect.fail(lost());
    const actions = [{ kind: "click" as const, ...point }];
    const plan: AssistantPlan = { mode: "done", actions };
    if (
      bindButtons(buttons, actions, [button.name], surface.display)?.[0] !== button ||
      consequentialButton(button.name) ||
      needsAssistantConfirmation(plan, text)
    )
      return yield* Effect.fail(lost());
    this.#pendingRequest = null;
    yield* this.#execute(plan, window, { buttons: [button] });
  });

  readonly #localInputs = Effect.fn("ScreenAssistant.localInputs")(function* (
    this: ScreenAssistant,
    steps: readonly LocalStep[],
    target: AssistantTarget,
  ) {
    const { desktop, surface } = this.#options;
    const browser = isBrowserWindow(target);
    const named = steps.some(
      ({ kind }) => kind === "history" || kind === "app" || kind === "menu" || (browser && kind === "edit"),
    );
    const buttons = named ? yield* desktop.buttons(target) : [];
    const inputs: LocalInput[] = [];
    for (const step of steps) {
      if (step.kind === "input") inputs.push({ actions: step.actions });
      else if (step.kind === "scroll") {
        const action = scrollAction(step, surface, target.bounds);
        if (!action) return null;
        inputs.push({ actions: [action] });
      } else if (step.kind === "menu") {
        const name = menuName(step.path.at(-1) ?? "");
        if (buttons.some((button) => menuName(button.name) === name)) return null;
        inputs.push({ actions: [{ kind: "menu", path: [...step.path] }] });
      } else if (step.kind === "browser") {
        if (!browser) return null;
        inputs.push({ actions: [step.action] });
      } else if (step.kind === "edge") {
        if (!browser) return null;
        inputs.push({ actions: [{ kind: "key", name: step.key }] });
      } else if (step.kind === "edit") {
        const button = browser ? namedButton(buttons, step.name) : null;
        if (button && visiblePoint(surface, button.center))
          inputs.push({ actions: [{ kind: "click", ...button.center }], button });
        else inputs.push({ actions: [step.action], ...(browser ? { visibleEffect: step.name } : {}) });
      } else if (step.kind === "history" && browser && !buttons.some(({ name }) => name === step.name)) {
        inputs.push({ actions: [step.action] });
      } else {
        const button = namedButton(buttons, step.name);
        if (step.kind === "history") {
          if (!button || !visiblePoint(surface, button.center)) return null;
          inputs.push({ actions: [{ kind: "click", ...button.center }], button });
        } else {
          const action = button ? null : yield* desktop.appAction(step.name, step.launch);
          if (!action) return null;
          inputs.push({ actions: [action] });
        }
      }
    }
    return inputs.some(({ actions, button }) =>
      button
        ? consequentialButton(button.name)
        : needsAssistantConfirmation({ mode: "done", actions }, this.#request, target),
    )
      ? null
      : inputs;
  });

  readonly #commandWindow = Effect.fn("ScreenAssistant.commandWindow")(function* (
    this: ScreenAssistant,
    previous: AssistantTarget | null,
  ) {
    const front = yield* this.#front(false);
    if (front && (!previous || retitledWindow(previous, front))) return front;
    const parent = front ? yield* this.#options.desktop.besidePopover([], front) : null;
    if (!parent || !previous || !retitledWindow(previous, parent)) return yield* Effect.fail(windowChanged());
    this.#target = parent;
    return parent;
  });

  readonly #localInput = Effect.fn("ScreenAssistant.localInput")(function* (
    this: ScreenAssistant,
    { actions, button, visibleEffect }: LocalInput,
    previous: AssistantTarget,
  ) {
    const target = yield* this.#commandWindow(previous);
    const tiles = visibleEffect ? yield* this.#observation.read(target, screenTiles) : null;
    yield* this.#execute({ mode: "done", actions }, target, { shortcut: true, buttons: [button] });
    return { target, unchanged: tiles ? yield* this.#withoutEffect({ target, tiles }) : false };
  });

  readonly #drive = Effect.fn("ScreenAssistant.localCommand")(function* (
    this: ScreenAssistant,
    steps: readonly LocalStep[],
  ) {
    const started = performance.now();
    let target = yield* this.#commandWindow(this.#target);
    const inputs = yield* this.#localInputs(steps, target);
    if (!inputs) return false;
    this.#pendingRequest = null;
    this.#hidePointer();
    for (const [index, input] of inputs.entries()) {
      const sent = yield* this.#localInput(input, target).pipe(
        Effect.retry({
          times: input.actions.length === 1 ? 1 : 0,
          while: (error) => error.message === sourceText("error.computerUse.changed"),
        }),
      );
      target = sent.target;
      if (sent.unchanged) {
        logger.info("Glide gives a command without a visible effect to the model.", { step: index });
        this.#result = `Parts of this request that are done: ${index} of ${inputs.length}. The keyboard shortcut for ${input.visibleEffect} was sent next. ${NO_EFFECT} In a web app, use its own button. Continue from there.`;
        return false;
      }
    }
    this.#lastCommand = [...steps];
    logger.info("Glide ran a command without a model.", {
      steps: steps.map((step) => step.kind),
      ms: Math.round(performance.now() - started),
    });
    return true;
  });

  readonly #driveMenu = Effect.fn("ScreenAssistant.menuCommand")(function* <A, E>(
    this: ScreenAssistant,
    matches: (path: readonly string[]) => boolean,
    otherwise: Effect.Effect<A, E>,
  ) {
    const target = yield* this.#front(false).pipe(Effect.catch(() => Effect.succeed(null)));
    const path = target ? yield* this.#options.desktop.menuCommand(target, matches) : null;
    if (!path || !(yield* this.#drive([{ kind: "menu", path }]))) yield* otherwise;
  });

  readonly #undoDrawing = Effect.fn("ScreenAssistant.undoDrawing")(function* (
    this: ScreenAssistant,
    { drawing, unfinished }: { drawing: GlideDrawing | null; unfinished: DrawnPart | null },
    command: readonly LocalStep[],
  ) {
    const started = performance.now();
    let target = yield* this.#commandWindow(this.#target);
    this.#observation.invalidate();
    const known = yield* this.#withVisiblePart(drawing, unfinished, target);
    if (!known || !sameAssistantWindow(target, known.target)) return yield* this.#drive(command);
    const { summaries, checks, visibleItems, inputs: limit } = known;
    if (!(yield* this.#withFrame((frame) => checks.every((check) => check(frame, true)))))
      return yield* this.#drive(command);
    this.#pendingRequest = null;
    this.#hidePointer();
    const summary = summaries.join(" ");
    const input = (yield* this.#localInputs(command, target))?.[0];
    const removed = (count: number) => {
      this.#record(`Glide removed its last drawing with Undo: ${summary}`);
      logger.info("Glide removed its last drawing.", { count, ms: Math.round(performance.now() - started) });
      return true;
    };
    const progress = (frame: ScreenAskImage) => ({
      gone: checks.every((check) => check(frame, false)),
      visible: visibleItems.reduce((sum, visibleIn) => sum + visibleIn(frame), 0),
    });
    let count = 0;
    while (input && count < limit) {
      count++;
      const sent = yield* this.#localInput({ ...input, visibleEffect: "undo" }, target).pipe(Effect.result);
      if (Result.isFailure(sent)) {
        if (sent.failure.message !== sourceText("error.computerUse.changed") || !input.button)
          return yield* Effect.fail(sent.failure);
        break;
      }
      target = sent.success.target;
      if (sent.success.unchanged) break;
      let now = yield* this.#withFrame(progress);
      if (!now.gone && now.visible < 2) {
        yield* Effect.sleep(UNDO_SETTLE_MS);
        this.#observation.invalidate();
        now = yield* this.#withFrame(progress);
      }
      if (now.gone) return removed(count);
    }
    if (count > 1 && input?.button) {
      target = yield* this.#commandWindow(target);
      const { name } = input.button;
      const buttons = yield* this.#options.desktop.buttons(target);
      this.#observation.invalidate();
      if (
        buttons.some((button) => button.name === name && !button.enabled) &&
        !(yield* this.#withFrame((frame) => checks.every((check) => check(frame, true))))
      )
        return removed(count - 1);
    }
    logger.info("Glide gives the removal of its drawing to the model.", {
      count,
      ms: Math.round(performance.now() - started),
    });
    this.#result = `Glide used Undo to remove its last drawing: ${summary}. Parts of it can still be there. Look at this fresh picture. Undo only the parts of that drawing that remain, and keep everything else.`;
    return false;
  });

  readonly #withoutEffect = Effect.fn("ScreenAssistant.withoutEffect")(function* (
    this: ScreenAssistant,
    { target, tiles }: SentInput,
  ) {
    const { desktop, sharing, surface } = this.#options;
    const region = windowPixels(surface, target, GRID);
    for (const wait of EFFECT_WAITS_MS) {
      if (wait) yield* this.#observation.waitForChange(wait);
      if (!sharing() || desktop.stopped()) return false;
      const front = yield* desktop.front();
      if (!front || !sameAssistantWindow(front, target)) return false;
      const same = yield* this.#observation.read(front, (frame) => sameRegion(tiles, screenTiles(frame), region));
      if (!same) return false;
    }
    return true;
  });

  readonly #drawEarly = Effect.fn("ScreenAssistant.drawEarly")(function* (
    this: ScreenAssistant,
    early: EarlyDrawing,
    target: AssistantTarget,
    tiles: ScreenTiles,
  ) {
    for (;;) {
      const item = yield* early.next();
      if (!item || !(yield* this.#earlyItemFits(early, item, target, tiles)) || early.closed) return;
      if (!early.started) {
        this.#hidePointer();
        yield* this.#keepVisiblePart(target);
      }
      this.#steer = "closed";
      early.begin(item, this.#options.surface.display);
      this.#unfinished = {
        target,
        summary: early.summary || this.#request,
        edits: early.startedItems,
        inputs: item.to,
        tiles,
      };
      yield* this.#execute(item.plan, target, { drawing: true, shortcut: true, range: item });
      early.finish(item);
    }
  });

  readonly #earlyItemFits = Effect.fn("ScreenAssistant.earlyItemFits")(function* (
    this: ScreenAssistant,
    early: EarlyDrawing,
    { plan, from, to }: Pick<DrawingItem, "plan" | "from" | "to">,
    target: AssistantTarget,
    tiles: ScreenTiles,
  ) {
    const { desktop, surface } = this.#options;
    const actions = plan.actions.slice(from, to);
    const samples = editSamples(plan.edits.items, surface.display);
    if (
      needsAssistantConfirmation({ ...plan, actions: [...actions, { kind: "click", x: 0, y: 0 }] }, this.#request) ||
      !desktop.containsPoints(actions, target) ||
      samples.some((group) => group.some((point) => !visiblePoint(surface, point)))
    )
      return false;
    const part = { ...plan, actions };
    const free = () => buttonsUnder(early.buttons ?? [], part, [], surface.display).free;
    const known = !!early.buttons;
    early.buttons ??= yield* desktop.buttons(target);
    if (!free()) {
      if (!known || !early.started) return false;
      for (const wait of BUTTON_WAITS_MS) {
        yield* Effect.sleep(wait);
        early.buttons = yield* desktop.buttons(target);
        if (free()) break;
      }
      if (!free()) return false;
    }
    if (!early.tiles) {
      yield* desktop.returnToWindow(this.#front(true), target, this.#raise);
      this.#observation.invalidate();
      early.tiles = yield* this.#withFrame((frame) => screenTiles(frame));
    }
    return visualCheck(tiles, samples)(early.tiles, false);
  });

  #withPart(drawing: GlideDrawing | null, { target, summary, edits, inputs, tiles }: DrawnPart): GlideDrawing {
    const { display } = this.#options.surface;
    return {
      target,
      summaries: [...(drawing?.summaries ?? []), summary],
      checks: [...(drawing?.checks ?? []), visualCheck(tiles, editSamples(edits, display))],
      visibleItems: [
        ...(drawing?.visibleItems ?? []),
        (frame) => edits.length - undrawnEdits(edits, display, tiles, frame).length,
      ],
      inputs: (drawing?.inputs ?? 0) + inputs,
    };
  }

  readonly #withVisiblePart = Effect.fn("ScreenAssistant.withVisiblePart")(function* (
    this: ScreenAssistant,
    drawing: GlideDrawing | null,
    part: DrawnPart | null,
    target: AssistantTarget,
  ) {
    if (!part || !sameAssistantWindow(target, part.target)) return drawing;
    const missing = yield* this.#withFrame((frame) =>
      undrawnEdits(part.edits, this.#options.surface.display, part.tiles, frame),
    );
    const edits = part.edits.filter((edit) => !missing.includes(edit));
    return edits.length ? this.#withPart(drawing, { ...part, edits }) : drawing;
  });

  readonly #keepVisiblePart = Effect.fn("ScreenAssistant.keepVisiblePart")(function* (
    this: ScreenAssistant,
    target: AssistantTarget,
  ) {
    const part = this.#unfinished;
    if (!part) return;
    this.#drawing = yield* this.#withVisiblePart(this.#drawing, part, target);
    this.#unfinished = null;
  });

  #withFrame<A>(read: (image: ScreenAskImage) => A) {
    return this.#observation.read(this.#target, read);
  }

  readonly #checkResult = Effect.fn("ScreenAssistant.checkResult")(function* (
    this: ScreenAssistant,
    visible: (image: ScreenAskImage, expectChange: boolean) => boolean,
  ) {
    for (const delay of RESULT_WAITS_MS) {
      if (delay) yield* Effect.sleep(delay);
      yield* this.#checkRunning;
      yield* this.#front(true);
      this.#observation.invalidate();
      if (yield* this.#withFrame((image) => visible(image, true))) return true;
    }
    return false;
  });

  readonly #planFitsWindow = Effect.fn("ScreenAssistant.planFitsWindow")(function* (
    this: ScreenAssistant,
    { actions = [], edits }: AssistantPlan,
    window: AssistantTarget,
    seen: ScreenTiles,
  ) {
    const { desktop, surface } = this.#options;
    const first = actions.find((action) => action.kind !== "wait");
    if (
      !first ||
      (!edits && !pointsOf(first).length) ||
      actions.some((action) => action.kind === "launch" || action.kind === "focus" || action.kind === "open") ||
      !desktop.containsPoints(actions, window)
    )
      return false;
    this.#target = window;
    const front = yield* Effect.result(
      desktop.returnToWindow(this.#front(true), window, { used: true }, WINDOW_FOCUS_MS),
    );
    if (Result.isFailure(front)) return false;
    const samples = edits ? editSamples(edits.items, surface.display) : actions.flatMap(pointsOf).map((at) => [at]);
    const unchanged = visualCheck(seen, samples);
    this.#observation.invalidate();
    return yield* this.#withFrame((frame) => unchanged(frame, false));
  });

  readonly #sampleFrame = Effect.fn("ScreenAssistant.sampleFrame")(function* (
    this: ScreenAssistant,
    history: ScreenFrameHistory,
  ) {
    const { desktop } = this.#options;
    yield* this.#checkRunning;
    const front = desktop.available() ? yield* desktop.front() : null;
    if (this.#target && (!front || !sameAssistantWindow(front, this.#target)))
      return yield* Effect.fail(windowChanged());
    yield* this.#observation.read(front, (image) => history.add(image));
  });

  readonly #sample = Effect.fn("ScreenAssistant.sample")(function* (
    this: ScreenAssistant,
    history: ScreenFrameHistory,
    immediate: boolean,
  ) {
    for (let count = 0; count < 6; count++) {
      if (count || !immediate) yield* this.#observation.waitForChange(WATCH_SAMPLE_MS);
      yield* this.#sampleFrame(history);
    }
    return yield* Effect.never;
  });

  readonly #loop = Effect.fn("ScreenAssistant.loop")(function* (
    this: ScreenAssistant,
    update: string | null,
    verify = false,
    utteranceId?: number,
    replyRequest?: ReplyRequest | null,
  ) {
    const options = this.#options;
    const requestedPosition = replyRequest ? replyLocation(replyRequest, this.#view.marks) : null;
    const replyHidden = this.#replyHidden;
    const desktop = options.desktop;
    const history = yield* Effect.acquireRelease(
      Effect.sync(() => new ScreenFrameHistory()),
      (frames) => Effect.sync(() => frames.clear()),
    );
    let drawings = drawingOnly(update ?? this.#request) || (this.#following && drawingOnly(this.#request));
    const cleared = this.#cleared;
    const hidden = this.#pointerHidden;
    let watching = false;
    let separateClick = false;
    let dragUnavailable = false;
    let checkWindow = true;
    let reviewPage: AssistantPlan | null = null;
    let refocused = 0;
    let covered = 0;
    let unreadable = false;
    let partial = 0;
    let mixed = 0;
    let unmarked = false;
    let repairs = 0;
    let sent: SentInput | null = null;
    let withoutEffect = 0;
    for (let step = 0; step < MAX_STEPS; step++) {
      if (desktop.stopped()) return yield* Effect.fail(stoppedByUser());
      const began = performance.now();
      if (sent && !verify) {
        withoutEffect = (yield* this.#withoutEffect(sent)) ? withoutEffect + 1 : 0;
        if (withoutEffect) {
          logger.info("Glide input had no visible effect.", { step, withoutEffect });
          this.#result = `${this.#result} ${withoutEffect < MAX_WITHOUT_EFFECT ? NO_EFFECT : STILL_NO_EFFECT}`;
          if (withoutEffect >= MAX_WITHOUT_EFFECT) {
            this.#queue.length = 0;
            verify = true;
          }
        }
      }
      sent = null;
      if (step && !update && !verify && !watching && !reviewPage && !this.#following) {
        update = this.#takeSpeech();
        if (update) {
          drawings = drawingOnly(update);
          this.#show({});
        }
      }
      this.#steer = watching || reviewPage || this.#following ? "closed" : verify ? "replace" : "update";
      const screen = options.sharing();
      const inspect = screen && desktop.available();
      const control = inspect && !verify && !drawings;
      const keepTarget: boolean = checkWindow || separateClick || dragUnavailable;
      if (keepTarget && !verify && this.#target && !inspect)
        return yield* Effect.fail(new Error(sourceText("error.computerUse.enable")));
      let target: AssistantTarget | null = inspect ? yield* this.#front(keepTarget && !verify) : null;
      const refers = !verify && step === 0 && pointerClick(update ?? this.#request) && !this.#userPointer;
      const reference = refers ? this.#tracked : null;
      if (refers && (!reference || !control || !target || !sameAssistantWindow(reference.window, target)))
        return yield* Effect.fail(windowChanged());
      const earlier = history.ages();
      const direct: boolean =
        control &&
        !!target &&
        !watching &&
        !update &&
        !this.#following &&
        !this.#result &&
        clickInstruction(this.#request);
      const outline =
        drawings && step === 0 && !update && !verify && !this.#following ? buttonOutline(this.#request) : null;
      const targets: string[] =
        direct && step === 0 ? clickTargets(this.#request, directClickCount(this.#request)) : [];
      const preparedButtons =
        targets.length && target
          ? this.#speech.controls.take(utteranceId, target, targets, (point) => visiblePoint(options.surface, point))
          : [];
      if (!preparedButtons) return yield* Effect.fail(windowChanged());
      const buttons: readonly ScreenButton[] = preparedButtons.length
        ? preparedButtons
        : (direct || outline) && target
          ? yield* desktop.buttons(target)
          : [];
      if (outline && target) {
        const button = namedButton(buttons, outline.label);
        if (button) {
          const current = yield* desktop.checkButton(target, button);
          if (cleared !== this.#cleared || !options.sharing() || desktop.stopped()) return;
          const mark = outlineMark(options.surface, current.bounds, outline, randomUUID());
          if (!mark) return yield* Effect.fail(new Error(sourceText("error.computerUse.markPosition")));
          this.#pendingRequest = null;
          this.#show(renderPlan(this.#replyStyle, this.#view, { mode: "done", marks: [mark] }));
          return;
        }
      }
      if (direct && buttons.length && step === 0) {
        const selected = preparedButtons.length
          ? preparedButtons
          : localButtons(buttons, targets, (point) => visiblePoint(options.surface, point));
        if (selected.length) {
          const local: AssistantPlan = {
            mode: "done",
            actions: selected.map((button) => ({ kind: "click", ...button.center })),
          };
          if (
            !selected.some(({ name }) => consequentialButton(name)) &&
            !needsAssistantConfirmation(local, this.#request)
          ) {
            this.#pendingRequest = null;
            this.#hidePointer();
            yield* this.#execute(local, target, { buttons: selected });
            return;
          }
        }
      }
      if (reference) this.#observation.invalidate();
      const looked = performance.now();
      const image: StepImage | undefined = screen
        ? yield* this.#withFrame((frame): StepImage => {
            if (reference && target) this.#locatePointer(target, frame);
            const encoded = options.encode(frame, history);
            history.begin(frame);
            return {
              ...encoded,
              tiles: control ? screenTiles(frame) : undefined,
              regions: direct || verify || watching ? undefined : replyRegions(frame, options.surface.display),
              panel: options.surface.panel(),
            };
          })
        : undefined;
      const pictureMs = Math.round(performance.now() - looked);
      if (screen !== options.sharing()) {
        this.#queue.length = 0;
        return;
      }
      if (reference && this.#tracked !== reference) return yield* Effect.fail(windowChanged());
      const selectedMark = reference?.mark;
      const canvas: AssistantImageSize = image?.size ?? overlayCanvas(options.surface.display);
      const browser =
        control && (step === 0 || reviewPage) && !update && !this.#result && !this.#userPointer
          ? requestedLinkBrowser(this.#request, this.#pendingRequest?.browser, options.linkBrowser)
          : undefined;
      if (reviewPage && !browser?.answering) return;
      const checkOpen =
        !reviewPage &&
        browser?.answering &&
        this.#view.reply &&
        target &&
        target.appName.toLowerCase() !== browser.name.toLowerCase();
      const current: AssistantContext = {
        request: this.#request,
        source: this.#source,
        update,
        recent: this.#recent,
        memory: this.#memory,
        result: reviewPage
          ? "No input was sent. Check the original request and the answer again. Use only a single open action if clear and safe. Otherwise ask or explain the restriction."
          : verify
            ? `${this.#result} Report the visible result only. Do not retry or continue.`
            : this.#result,
        front: target?.appName ?? null,
        ...(browser && { linkBrowser: browser.name }),
        control,
        screen,
        view: screen
          ? this.#view
          : { ...this.#view, marks: this.#view.marks.filter((mark) => !this.#privateMarks.has(mark)) },
        canvas,
        ...(control && {
          letterWidth: Math.round((EDITOR_LETTER_WIDTH * 10 * canvas.width) / options.surface.display.width) / 10,
        }),
        ...(selectedMark && { pointerTarget: gridToImage(canvas, selectedMark) }),
        ...(this.#userPointer && image && !selectedMark && { userPointer: gridToImage(canvas, this.#userPointer) }),
        ...(image && target && control ? { window: windowPixels(options.surface, target, image.size) } : {}),
        ...(earlier.length ? { earlier } : {}),
        ...(this.#pendingRequest && this.#pendingRequest.text !== this.#request
          ? { pendingRequest: this.#pendingRequest.text.slice(0, 600) }
          : {}),
      };
      const { context, clicks, waiting } = reference
        ? { context: current, clicks: 1, waiting: [] }
        : groupClicks(current, separateClick ? [] : this.#queue);
      const requested = reference ? [] : clickTargets(context.request, clicks).map(buttonLabel);
      const { names: labels, positions }: Partial<ReturnType<typeof buttonSequence>> & { names: string[] } = image
        ? buttonSequence(buttons, context.request, clicks, requested, image.size, (spot) =>
            visiblePoint(options.surface, spot),
          )
        : { names: requested };
      const request = assistantPrompt(context, clicks, positions);
      const prompt = unreadable ? `${request}\n${UNREADABLE_ANSWER}` : request;
      if (prompt.length > SCREEN_ASSISTANT_PROMPT_LIMIT) return yield* Effect.fail(failed());
      const first = labels[0] && namedButton(buttons, labels[0]);
      if (first) this.#previewAt(first.center);
      const preparation =
        clicks && target && !buttons.length
          ? yield* desktop.prepareClick(target).pipe(Effect.result, Effect.forkChild)
          : null;
      const streamMarks = drawings || !screen;
      const streamReply = !clicks && step === 0 && !watching && !drawings;
      const ink: PendingInk | null =
        (streamMarks || streamReply) && !verify && cleared === this.#cleared ? { target, screen, marks: [] } : null;
      this.#ink = ink;
      const asked = performance.now();
      const preparationMs = Math.round(asked - began);
      logger.info("Glide asks the model.", { step, preparationMs, pictureMs });
      const early: EarlyDrawing | null =
        control && image?.tiles && !clicks && !watching && !update && !direct && !reference && !reviewPage && !checkOpen
          ? new EarlyDrawing()
          : null;
      const earlyWork =
        early && target && image?.tiles
          ? yield* this.#drawEarly(early, target, image.tiles).pipe(Effect.result, Effect.forkChild)
          : null;
      const decision = this.#step(
        prompt,
        image?.jpeg,
        ink || early
          ? {
              size: canvas,
              display: options.surface.display,
              edits: early ? (offered) => early.offer(offered) : undefined,
              show:
                ink && streamMarks
                  ? (marks) => {
                      if (this.#ink !== ink || this.#closed || desktop.stopped()) return;
                      ink.marks = marks;
                      this.#show({});
                    }
                  : undefined,
              reply:
                ink && streamReply && !checkOpen
                  ? (preview) => {
                      if (this.#ink !== ink || this.#closed || desktop.stopped() || replyHidden !== this.#replyHidden)
                        return;
                      ink.preview = preview && {
                        reply: preview.reply,
                        ...screenReplyLayout(preview, image?.regions, options.surface.display, requestedPosition),
                      };
                      this.#show({});
                    }
                  : undefined,
            }
          : undefined,
      );
      const received: Result.Result<ScreenAssistantAnswer, Error> = yield* (
        watching && screen ? Effect.raceFirst(decision, this.#sample(history, false)) : decision
      ).pipe(Effect.result);
      const answered = Math.round(performance.now() - asked);
      this.#steer = "closed";
      if (Result.isSuccess(received)) this.#restarts = 0;
      early?.close();
      const drawn = earlyWork ? yield* Fiber.join(earlyWork) : null;
      const started: EarlyDrawing | null = early?.started ? early : null;
      if (Result.isFailure(received) && (!started || desktop.stopped())) return yield* Effect.fail(received.failure);
      const answer: ScreenAssistantAnswer | null = Result.isSuccess(received) ? received.success : null;
      const abandoned = ink && this.#ink !== ink;
      this.#ink = null;
      if (screen !== options.sharing()) {
        this.#queue.length = 0;
        return;
      }
      if (abandoned && cleared !== this.#cleared && !started) return;
      const model = answer?.model ?? this.#view.model;
      if (ink) this.#view = { ...this.#view, model };
      else this.#show({ model });
      let plan: AssistantPlan | null = answer
        ? assistantPlan(redactSecrets(answer.text), canvas, clicks, positions, options.surface.display)
        : null;
      logger.info("Glide planned a step.", {
        step,
        source: this.#source,
        update: update !== null,
        requestChars: context.request.length,
        screen,
        control,
        front: target?.appName ?? null,
        model,
        ms: answered,
        preparationMs,
        pictureMs,
        ...(started ? { drawnEarly: started.sent } : {}),
        mode: plan?.mode ?? null,
        actions: plan?.actions?.map((action) => action.kind) ?? [],
        ...(logsRequestText
          ? {
              request: redactSecrets(update ?? context.request),
              clicks,
              state: redactSecrets(request.slice(request.lastIndexOf("\n") + 1)).slice(0, 4000),
              answer: redactSecrets(answer?.text ?? "").slice(0, 800),
            }
          : {}),
      });
      if (!plan?.actions) this.#previewAt(null);
      if (started) {
        const rest = started.continues(plan) ? { plan, from: started.sent, to: plan.actions.length } : null;
        if (rest)
          this.#undrawn = missingEdits(
            rest.plan.actions,
            rest.plan.edits.tools,
            drawn && Result.isFailure(drawn) ? this.#sentInputs : started.sent,
            canvas,
          );
        if (drawn && Result.isFailure(drawn)) return yield* Effect.fail(drawn.failure);
        const fits =
          rest &&
          target &&
          image?.tiles &&
          (rest.from >= rest.to || (yield* this.#earlyItemFits(started, rest, target, image.tiles)));
        if (!fits) {
          logger.info("Glide looks again after an early drawing.", { step, sent: started.sent, valid: !!rest });
          if (++partial > WINDOW_RECOVERIES) {
            if (Result.isFailure(received)) return yield* Effect.fail(received.failure);
            this.#queue.length = 0;
            verify = true;
          }
          this.#result = verify
            ? DRAWING_STOPPED
            : rest
              ? `${DRAWN_PART_HIDDEN}${this.#undrawn}`
              : drawnPart(started.summary);
          this.#record(`Glide drew a part of: ${started.summary}`);
          const front = yield* this.#front(false);
          if (front && target && sameAssistantWindow(front, target)) yield* this.#keepVisiblePart(target);
          this.#show({});
          this.#observation.invalidate();
          history.clear();
          checkWindow = true;
          continue;
        }
      }
      if (update && plan?.update === "ignored" && plan.actions && drawingOnly(this.#request)) plan = { mode: "ignore" };
      if (!plan || (drawings && plan.actions) || (plan.mode === "ignore" && this.#source !== "voice")) {
        if (unreadable) return yield* Effect.fail(failed());
        unreadable = true;
        logger.info("Glide asks again after an unreadable answer.", { step });
        history.clear();
        this.#show({});
        step--;
        continue;
      }
      unreadable = false;
      if (target && plan.edits && !started) yield* desktop.returnToWindow(this.#front(true), target, this.#raise);
      else if (target && (replyOnly(plan) ? abandoned && plan.mode !== "ask" : abandoned || ink?.retitled))
        yield* this.#front(true);
      if (
        checkOpen &&
        plan.mode === "done" &&
        replyOnly(plan) &&
        replyHidden === this.#replyHidden &&
        cleared === this.#cleared
      ) {
        reviewPage = plan;
        continue;
      }
      if (reviewPage) {
        if (cleared !== this.#cleared || replyHidden !== this.#replyHidden || options.linkBrowser?.() !== browser?.name)
          return;
        const reply = replyOnly(plan) && (plan.mode === "ask" || plan.mode === "done");
        if (!opensOnePage(plan) && !reply) plan = reviewPage;
        reviewPage = null;
      }
      checkWindow = !plan.actions?.some((action) => action.kind !== "wait");
      if (drawings && target && plan.marks?.length) yield* this.#front(true);
      if (drawings && cleared !== this.#cleared) {
        if (plan.mode === "ask") this.#queue.length = 0;
        return;
      }
      this.#updates = "";
      this.#watching = plan.mode === "watch" && !verify;
      if (waiting.length && !plan.actions && plan.mode === "continue") {
        separateClick = true;
        history.clear();
        if (plan.nextMs) yield* Effect.sleep(plan.nextMs);
        continue;
      }
      if (plan.mode === "confirm" && target && restorableRemoval(plan, this.#request, target))
        plan = { ...plan, mode: "continue" };
      if (plan.mode === "ask" || (verify && plan.mode !== "done") || (clicks && !plan.actions && plan.mode === "done"))
        this.#queue.length = 0;
      if (plan.mode === "ignore") {
        if (!update && !this.#following && !this.#result) this.#request = "";
        if (this.#following || !update) return;
        this.#forgetUpdate();
        update = null;
        drawings = drawingOnly(this.#request);
        continue;
      }
      if (plan.mode === "follow" && !verify) this.#following = true;
      if (update) {
        if (this.#following) this.#record(`Narration: ${update}`);
        else if (plan.update === "ignored") this.#forgetUpdate();
        else if (plan.update === "added") this.#request = `${this.#request}\n${update}`.slice(-SCREEN_ASSISTANT_TEXT);
        else {
          this.#record(`Earlier instructions: ${this.#request}`);
          this.#request = update;
        }
        this.#sourceBeforeUpdate = null;
        update = null;
      }
      if (dragUnavailable && plan.actions?.some((action) => action.kind === "drag" || needsSystemPointer(action)))
        return yield* Effect.fail(new Error(sourceText("error.computerUse.backgroundDrag")));
      if (plan.actions && verify) {
        logger.info("Glide dropped input from a final check.", { step });
        return yield* Effect.fail(new Error(sourceText("error.computerUse.limit")));
      }
      if (plan.actions && (!control || !desktop.available()))
        return yield* Effect.fail(new Error(sourceText("error.computerUse.enable")));
      const beside =
        target && plan.actions && !started && !desktop.containsPoints(plan.actions, target)
          ? yield* desktop.besidePopover(plan.actions, target)
          : null;
      if (beside) {
        target = beside;
        this.#target = beside;
        this.#observation.invalidate();
      }
      const outside =
        target && !started ? plan.actions?.find((action) => !desktop.containsPoints([action], target)) : undefined;
      if (outside && desktop.promptCovers([outside])) return yield* Effect.fail(promptInTheWay());
      let raised = false;
      if (outside && "x" in outside && refocused < WINDOW_RECOVERIES) {
        refocused++;
        this.#previewAt(null);
        const shown = yield* desktop.focusAt(outside.x, outside.y);
        raised =
          !!shown?.uncovered &&
          !reference &&
          !!image?.tiles &&
          (yield* this.#planFitsWindow(plan, shown.window, image.tiles));
        logger.info("Glide focused the window under a step.", { app: shown?.window.appName ?? null, planned: raised });
        if (raised && shown) target = shown.window;
        else {
          if (shown) yield* this.#front(false);
          this.#observation.invalidate();
          history.clear();
          checkWindow = false;
          this.#result = `${
            shown
              ? `Your last step pointed at ${shown.window.appName}, which was not in front. Glide brought it to the front and sent no other input. Inspect this fresh picture and plan the step again in that window.`
              : "Your last step pointed outside the front window, so Glide sent no input. Act only inside the front window. To use another app, focus it in a separate step first."
          }${this.#undrawn}`;
          continue;
        }
      }
      const touches = plan.edits || plan.actions?.some((action) => action.kind === "click");
      const planned = plan.actions ?? [];
      const underPlan = (found: readonly ScreenButton[]) => buttonsUnder(found, plan, labels, options.surface.display);
      const candidates = started
        ? []
        : (!direct || beside || raised) && target && touches
          ? (plan.edits && !raised && early?.buttons) || (yield* desktop.buttons(target))
          : buttons;
      let under = underPlan(candidates);
      let tiles = image?.tiles;
      if (plan.edits && target && !under.free && !covered && !needsAssistantConfirmation(plan, this.#request, target)) {
        const selectTool = planned.slice(0, 2);
        if (selectTool.every((action) => action.kind === "key")) {
          yield* this.#front(true);
          yield* this.#execute({ mode: "continue", actions: selectTool }, target, { drawing: true, shortcut: true });
          yield* Effect.sleep(250);
          const cleared = underPlan(yield* desktop.buttons(target));
          if (cleared.free) {
            yield* this.#front(true);
            this.#observation.invalidate();
            tiles = yield* this.#withFrame((frame) => screenTiles(frame));
            under = cleared;
            logger.info("Glide removed the buttons under a drawing.", { step });
          }
        }
      }
      const { bound, editEndButtons } = under;
      if (plan.edits && target && !under.free && !needsAssistantConfirmation(plan, this.#request, target)) {
        covered++;
        const names = [...(bound ?? []), ...(editEndButtons ?? [])].flatMap((button) => (button ? [button.name] : []));
        logger.info("Glide found a button under a drawing.", { covered, buttons: names.length });
        this.#result =
          covered === 1
            ? DRAWING_COVERED
            : `Your drawing still starts, ends or writes on a button${names.length ? ` (${redactSecrets([...new Set(names)].join(", ")).slice(0, 120)})` : ""}, so Glide sent no input. Draw in an area without buttons.`;
        if (covered > WINDOW_RECOVERIES) {
          this.#queue.length = 0;
          this.#result =
            "Your drawing covers a button again, so Glide drew nothing. In one short sentence, ask the user to choose a free area for the drawing. No more inputs.";
          verify = true;
        }
        this.#observation.invalidate();
        history.clear();
        checkWindow = true;
        continue;
      }
      if (
        !bound ||
        !editEndButtons ||
        editEndButtons.some(Boolean) ||
        bound.some((button) => button && (plan.edits || !visiblePoint(options.surface, button.center)))
      )
        return yield* Effect.fail(windowChanged());
      const click = plan.actions?.[0];
      if (reference && click) {
        const location = current.pointerTarget;
        if (
          !target ||
          !location ||
          click.kind !== "click" ||
          !plainClick(click) ||
          Math.hypot((click.x * canvas.width) / 1000 - location.x, (click.y * canvas.height) / 1000 - location.y) > 8
        )
          return yield* Effect.fail(windowChanged());
        const atPointer = bindButtons(
          candidates,
          [{ kind: "click", x: reference.mark.x, y: reference.mark.y }],
          [],
          options.surface.display,
        );
        if (!atPointer || atPointer[0] !== bound[0]) return yield* Effect.fail(windowChanged());
        yield* this.#front(true);
        this.#observation.invalidate();
        if (
          reference !== this.#tracked ||
          !options.sharing() ||
          desktop.stopped() ||
          !(yield* this.#withFrame((frame) => this.#locatePointer(target, frame))) ||
          this.#tracked !== reference ||
          selectedMark !== reference.mark
        )
          return yield* Effect.fail(windowChanged());
      }
      const named = bound.find((button) => button && consequentialButton(button.name))?.name;
      const wanted = waiting.length ? context.request : this.#request;
      const sure = named || needsAssistantConfirmation(plan, wanted, target ?? undefined);
      const certainty = sure ? "final" : finalStep(plan, wanted, bound.map(Boolean));
      if (certainty === "unclear" && !unmarked) {
        unmarked = true;
        logger.info("Glide asks if a step only prepares the final action.", { step });
        this.#result = UNMARKED_STEP;
        this.#previewAt(null);
        this.#observation.invalidate();
        history.clear();
        separateClick = true;
        checkWindow = true;
        continue;
      }
      unmarked = false;
      if (certainty !== "clear") {
        if (plan.actions?.length !== 1 && mixed < WINDOW_RECOVERIES) {
          mixed++;
          logger.info("Glide separates a step that needs approval.", { step });
          this.#result = MIXED_APPROVAL;
          this.#previewAt(null);
          this.#observation.invalidate();
          history.clear();
          separateClick = true;
          checkWindow = true;
          continue;
        }
        if (!target || !plan.summary || plan.actions?.length !== 1 || plan.repeat) return yield* Effect.fail(failed());
        const text = approvalText(plan.summary, named ?? approvedSubject(plan.actions[0]));
        this.#pendingRequest = null;
        this.#following = false;
        this.#hidePointer();
        const requestId = randomUUID();
        const unchanged =
          click?.kind === "click" && !bound[0] && image?.tiles ? visualCheck(image.tiles, [[click]]) : null;
        this.#sentence.drop();
        this.#pending = {
          requestId,
          plan,
          target,
          buttons: bound,
          expires: Date.now() + APPROVAL_MS,
          ...(unchanged ? { unchanged } : {}),
          ...(image?.tiles ? { seen: { tiles: image.tiles, panel: image.panel } } : {}),
        };
        this.#expiry = setTimeout(() => this.#decide(requestId, false), APPROVAL_MS);
        this.#show({
          confirmation: { requestId, text },
          title: redactSecrets(target.appName).slice(0, 64),
        });
        return;
      }
      const samples = plan.edits ? editSamples(plan.edits.items, options.surface.display) : [];
      const check = tiles && (plan.edits || plan.check) ? visualCheck(tiles, samples, plan.check) : null;
      if (plan.edits || plan.check) {
        if (
          !check ||
          !target ||
          (plan.check && !visibleRegion(options.surface, target, plan.check)) ||
          (!started && samples.some((group) => group.some((point) => !visiblePoint(options.surface, point))))
        )
          return yield* Effect.fail(windowChanged());
        if (!started) {
          yield* plan.edits
            ? desktop.returnToWindow(this.#front(true), target, this.#raise)
            : desktop.inputWindow(this.#front(true), target, this.#raise);
          this.#observation.invalidate();
        }
        if (!started && !(yield* this.#withFrame((frame) => check(frame, false)))) {
          logger.info("Glide dropped a step because the picture changed.", { step });
          return yield* Effect.fail(windowChanged());
        }
      }
      const firstAction = plan.actions?.[0];
      if (plan.actions) this.#hidePointer();
      if (firstAction?.kind === "click") this.#previewAt(bound[0]?.center ?? firstAction);
      let prepared = plan.actions && preparation && !raised ? yield* Fiber.join(preparation) : null;
      if (prepared && Result.isFailure(prepared) && target) {
        yield* desktop.inputWindow(this.#front(true), target, this.#raise);
        prepared = yield* Effect.result(desktop.prepareClick(target));
      }
      if (prepared && Result.isFailure(prepared)) return yield* Effect.fail(prepared.failure);
      if (plan.edits && target && tiles) {
        if (!started) yield* this.#keepVisiblePart(target);
        this.#unfinished = {
          target,
          summary: plan.summary ?? this.#request,
          edits: plan.edits.items,
          inputs: plan.actions?.length ?? 0,
          tiles,
        };
      }
      const outcome = yield* this.#execute(plan, target, {
        prepared: prepared?.success,
        waiting,
        buttons: bound,
        drawing: !!plan.edits,
        shortcut: !!plan.edits,
        ...(started ? { range: { from: started.sent, to: planned.length } } : {}),
      }).pipe(Effect.result);
      if (Result.isFailure(outcome)) {
        if (
          dragUnavailable ||
          outcome.failure.message !== sourceText("error.computerUse.backgroundDrag") ||
          firstAction?.kind !== "drag" ||
          !target ||
          !options.sharing() ||
          desktop.stopped() ||
          this.#sentInputs > 0
        ) {
          if (plan.edits && plan.actions)
            this.#undrawn = missingEdits(plan.actions, plan.edits.tools, this.#sentInputs, canvas);
          return yield* Effect.fail(outcome.failure);
        }
        dragUnavailable = true;
        this.#previewAt(null);
        yield* this.#front(true);
        this.#observation.invalidate();
        this.#result =
          "The driver refused the first drag without sending input. No background drag is available. Inspect this fresh screen. Use another safe method in this window that leaves the user's pointer alone, or ask. Do not retry the drag.";
        history.clear();
        continue;
      }
      if (!outcome.success) return;
      if (plan.edits) this.#undrawn = "";
      const { edits } = plan;
      const unchecked = check ? !(yield* this.#checkResult(check)) : false;
      const missing: readonly CanvasEdit[] =
        unchecked && edits && tiles
          ? yield* this.#withFrame((frame) => undrawnEdits(edits.items, options.surface.display, tiles, frame))
          : [];
      if (unchecked && (missing.length || !edits)) {
        const repair = missing.length > 0 && repairs++ < DRAWING_REPAIRS;
        logger.info("Glide did not find an expected change.", { step, missing: missing.length, repair });
        if (edits && target) yield* this.#keepVisiblePart(target);
        if (!repair) this.#queue.length = 0;
        if (edits) {
          if (plan.memory !== undefined) this.#memory = plan.memory;
          this.#record(
            `Unverified edits: ${plan.summary}. Glide sent them, but the picture did not change as expected. Check the latest picture before you draw again.`,
          );
        }
        this.#result = repair
          ? `Glide sent these edits: ${plan.summary}. The picture did not change as expected at these parts, in pixels of the earlier picture: ${redactSecrets(editPlaces(missing, canvas))}. A panel of the editor can be over that place while a tool is active. Look at this fresh picture. Draw only the parts that are really missing, clear of panels. Do not draw a visible part again. If a part does not fit there, move it to clear space and keep the drawing correct. If nothing is missing, finish without edits.`
          : edits
            ? `Glide sent these edits: ${plan.summary}. The picture near them did not change as expected. Look at this fresh picture. In one short sentence, say what is drawn now, then ask the user if you should draw the missing part again. No more inputs.`
            : "The expected area did not visibly change after the input. The result is uncertain. Explain what you can see and ask the user how to proceed. No more inputs.";
        verify = !repair;
        this.#show({});
        history.clear();
        continue;
      }
      if (plan.edits && this.#unfinished) {
        this.#drawing = this.#withPart(this.#drawing, this.#unfinished);
        this.#unfinished = null;
      }
      if (waiting.length && plan.actions) this.#request = context.request;
      if (plan.memory !== undefined) this.#memory = plan.memory;
      const currentOverlay = cleared === this.#cleared;
      this.#pendingRequest =
        plan.edits ||
        (currentOverlay && replyHidden === this.#replyHidden && (plan.mode === "ask" || (plan.memory && plan.reply)))
          ? {
              text: this.#request,
              ...(plan.mode === "ask" && browser && !browser.answering && { browser: browser.name }),
            }
          : null;
      if (currentOverlay) {
        const visible =
          replyHidden !== this.#replyHidden || (plan.actions && plan.mode === "continue")
            ? { ...plan, reply: null }
            : plan.reply
              ? { ...plan, ...screenReplyLayout(plan, image?.regions, options.surface.display, requestedPosition) }
              : plan;
        const rendered = renderPlan(this.#replyStyle, this.#view, visible, hidden === this.#pointerHidden);
        this.#show(
          this.#watching && !plan.title
            ? { ...rendered, title: options.translate("agent.screenAsk.live.checking") }
            : rendered,
        );
      }
      const result = plan.actions
        ? actionResult(plan.actions, plan.summary, Boolean(check), target?.appName, desktop.pageOnOtherDisplay)
        : "Observed screen.";
      if (plan.actions) this.#record(result);
      this.#result = `${result}${this.#undrawn}`;
      if (plan.mode !== "continue" && plan.mode !== "follow") this.#following = false;
      if ((clicks && plan.actions) || verify || (plan.mode !== "continue" && plan.mode !== "watch")) return;
      if (!screen) return yield* Effect.fail(new Error(sourceText("error.computerUse.enable")));
      if (browser && opensOnePage(plan)) verify = true;
      watching = plan.mode === "watch";
      if (watching && this.#queue.length) return;
      if (!watching || plan.actions) history.clear();
      if (!watching) {
        if (plan.actions?.some(changesWindow) && target && tiles && !check) sent = { target, tiles };
        if (!verify && !this.#following) this.#steer = "update";
        yield* Effect.sleep(Math.max(plan.actions ? 60 : 350, plan.nextMs ?? 250));
        continue;
      }
      const wait = plan.actions ? Math.max(60, plan.nextMs ?? 250) : (plan.nextMs ?? 0);
      if (wait) yield* Effect.raceFirst(Effect.sleep(wait), this.#sample(history, true));
      let delay = FIRST_WATCH_SAMPLE_MS;
      for (let idle = 0; !plan.actions && !history.changed && idle < UNCHANGED_SAMPLES; idle++) {
        yield* this.#sampleFrame(history);
        if (history.changed) break;
        yield* this.#observation.waitForChange(delay);
        delay = Math.min(delay * 2, WATCH_SAMPLE_MS);
      }
    }
    return yield* Effect.fail(new Error(sourceText("error.computerUse.limit")));
  }, Effect.scoped);

  readonly #execute = Effect.fn("ScreenAssistant.execute")(function* (
    this: ScreenAssistant,
    plan: AssistantPlan,
    target: AssistantTarget | null,
    {
      confirmed = false,
      drawing = false,
      shortcut = false,
      prepared,
      waiting = [],
      buttons = [],
      range,
    }: {
      confirmed?: boolean;
      drawing?: boolean;
      shortcut?: boolean;
      prepared?: PreparedClick | undefined;
      waiting?: readonly AssistantRequest[];
      buttons?: readonly (ScreenButton | undefined)[];
      range?: { from: number; to: number };
    } = {},
  ) {
    this.#steer = "closed";
    const title = stepTitle(plan) || (drawing ? this.#options.translate("agent.screenAsk.live.drawing") : "");
    if (title && title !== this.#view.title) this.#show({ title });
    const pace = plan.repeat ? { intervalMs: plan.repeat.intervalMs, changed: Deferred.makeUnsafe<void>() } : null;
    this.#pace = pace;
    let last = performance.now();
    const count = plan.repeat?.count ?? 1;
    const actions = plan.actions ?? [];
    const from = range?.from ?? 0;
    const to = range?.to ?? actions.length;
    const batch = actions.slice(from, to);
    this.#sentInputs = from;
    const usesPointer = (action: AssistantAction) =>
      action.kind === "click" || action.kind === "scroll" || action.kind === "drag";
    const repeatedPoint = actions.filter(usesPointer).length > 1;
    const desktop = this.#options.desktop;
    const activeKeys =
      shortcut &&
      !!target &&
      actions.every(navigationKey) &&
      (actions.length === 1 || (yield* desktop.navigationWithoutField(target)));
    const visible = (action: AssistantAction, index: number) => {
      if (!usesPointer(action)) return true;
      const surface = this.#options.surface;
      const start = action.kind === "click" && plainClick(action) ? (buttons[index]?.center ?? action) : action;
      return (
        visiblePoint(surface, start) &&
        (action.kind !== "drag" || visiblePoint(surface, { x: action.x2, y: action.y2 }))
      );
    };
    if (
      actions.length > 1 &&
      (!desktop.containsPoints(batch, target) || !batch.every((action, index) => visible(action, from + index)))
    )
      return yield* Effect.fail(desktop.promptCovers(batch) ? promptInTheWay() : windowChanged());
    for (let i = 0; i < count; i++) {
      if (i && pace) {
        for (;;) {
          const wait = pace.changed;
          yield* Effect.raceFirst(
            Effect.sleep(Math.max(20, last + pace.intervalMs - performance.now())),
            Deferred.await(wait),
          );
          if (wait === pace.changed) break;
        }
        last = performance.now();
      }
      let keyTarget = target;
      let restarts = 0;
      for (let index = from; index < to; index++) {
        const action = actions[index];
        if (!action) break;
        if (!this.#options.sharing() || !desktop.available())
          return yield* Effect.fail(new Error(sourceText("error.computerUse.enable")));
        if (index && waiting.length) {
          if (this.#queue[0] !== waiting[index - 1]) return false;
          this.#queue.shift();
        }
        this.#sentInputs = i * actions.length + index;
        const button = buttons[index];
        if (!visible(action, index)) return yield* Effect.fail(windowChanged());
        if (usesPointer(action)) this.#canvasCursor = drawing;
        this.#previewAt(button?.center ?? (action.kind === "click" || action.kind === "scroll" ? action : null));
        if (!button && !prepared && target && repeatedPoint && usesPointer(action)) {
          if (index === from && i === 0) yield* desktop.inputWindow(this.#front(true), target, this.#raise);
          prepared = yield* desktop.prepareClick(target);
        }
        const next = actions[index + 1];
        const waitForChange =
          confirmed || (!drawing && !!next && next.kind !== "wait" && !inputFollowsInOrder(action, next));
        const follow = keyboardFollow(actions[index - 1], action);
        const textField = drawing && actions[index - 1]?.kind === "click";
        const performed = desktop.perform(action, follow ? keyTarget : target, {
          follow,
          windowReturns: drawing ? this.#raise : null,
          inputReturns: index === from && i === 0 ? this.#raise : null,
          textField,
          waitForChange,
          shortcut,
          activeKeys,
          prepared,
          ...(button ? { button } : {}),
        });
        const outcome = yield* Effect.result(performed);
        if (Result.isFailure(outcome)) {
          if (!(outcome.failure instanceof TextFieldLeft) || ++restarts > MAX_LABEL_RESTARTS)
            return yield* Effect.fail(outcome.failure);
          yield* desktop.returnToWindow(this.#front(true), target, this.#raise);
          logger.info("Glide starts a label again after its window came back.");
          keyTarget = target;
          index -= LABEL_INPUTS_BEFORE_TEXT + 1;
          continue;
        }
        this.#observation.invalidate();
        keyTarget = outcome.success ?? target;
        if (next?.kind !== "click") this.#previewAt(null);
      }
    }
    this.#pace = null;
    this.#sentInputs = (count - 1) * actions.length + to;
    if (actions.some((action) => action.kind === "launch" || action.kind === "focus")) this.#target = null;
    return true;
  });

  stop(): Effect.Effect<void> {
    this.#revision++;
    this.#ink = null;
    this.#pendingRequest = null;
    this.#dismissPointQuestion();
    this.#canvasCursor = false;
    this.#previewAt(null);
    this.#suppressPreview = true;
    this.#following = false;
    this.#pace = null;
    this.#updates = "";
    this.#sentence.drop();
    this.#forgetApproval();
    const running = this.#active;
    const preparing = this.#preparing;
    this.#preparing = null;
    const previous = this.#stopping;
    const stopped = Deferred.makeUnsafe<void>();
    this.#stopping = stopped;
    this.#active = null;
    this.#queue.length = 0;
    this.#target = null;
    this.#watching = false;
    this.#show({
      busy: false,
      title: "",
      confirmation: null,
      error: null,
      marks: this.#view.marks.filter((mark) => mark.kind !== "pointer"),
    });
    return Effect.all(
      [
        this.#speech.stop(),
        this.#observation.stop(),
        preparing ? Fiber.interrupt(preparing) : Effect.void,
        running ? Fiber.interrupt(running) : Effect.void,
        previous ? Deferred.await(previous) : this.#options.desktop.stop(),
      ],
      {
        concurrency: "unbounded",
        discard: true,
      },
    ).pipe(
      Effect.ensuring(
        Effect.sync(() => {
          if (this.#stopping === stopped) this.#stopping = null;
          Deferred.doneUnsafe(stopped, Effect.void);
        }),
      ),
    );
  }

  close(): void {
    if (this.#closed) return;
    this.#closed = true;
    this.#options.dispose();
    Effect.runFork(this.stop());
    this.#view = initialView();
    this.#request = "";
    this.#recent = [];
    this.#memory = "";
    this.#result = "";
  }
}
