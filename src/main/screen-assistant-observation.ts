import type { ScreenAskImage } from "@openbot/contracts/ipc";
import { sourceText } from "@openbot/i18n/source";
import { createOpenBotLogger, toLogValue } from "@openbot/logging";
import { Deferred, Effect, Fiber, Result, Semaphore } from "effect";
import type { Rectangle } from "electron";
import { type AssistantTarget, sameAssistantWindow } from "./screen-assistant-desktop";
import { sameRectangle } from "./screen-geometry";

const logger = createOpenBotLogger("screen-assistant-observation");

interface ObservationOptions {
  allowed: () => boolean;
  front: () => Effect.Effect<AssistantTarget | null, Error>;
  capture: () => Effect.Effect<ScreenAskImage, Error>;
  panel: () => Rectangle | null;
  changedWindow: (target: AssistantTarget | null) => void;
  tracking: () => boolean;
  changedFrame: (target: AssistantTarget, image: ScreenAskImage) => void;
}

interface Frame {
  target: AssistantTarget;
  panel: Rectangle | null;
  image: ScreenAskImage;
  checked: number;
}

const TRACK_MS = 66;
const SAMPLE_MS = 140;
const QUIET_MS = 720;
const MAX_AGE_MS = 180;

function samePicture(a: ScreenAskImage, b: ScreenAskImage) {
  return (
    a.width === b.width &&
    a.height === b.height &&
    Buffer.from(a.bgra.buffer, a.bgra.byteOffset, a.bgra.byteLength).equals(b.bgra)
  );
}

export class ScreenObservation {
  readonly #options: ObservationOptions;
  readonly #lock = Semaphore.makeUnsafe(1);
  #latest: Frame | null = null;
  #worker: Fiber.Fiber<void> | null = null;
  #revision = 0;
  #failing = false;
  #changed = Deferred.makeUnsafe<void>();
  #wake = Deferred.makeUnsafe<void>();

  constructor(options: ObservationOptions) {
    this.#options = options;
  }

  invalidate(): void {
    this.#revision++;
    this.#latest?.image.bgra.fill(0);
    this.#latest = null;
  }

  start(): void {
    if (this.#worker || !this.#options.allowed()) return;
    const worker = Effect.runFork(this.#watch());
    this.#worker = worker;
    worker.addObserver(() => {
      if (this.#worker !== worker) return;
      this.#worker = null;
      this.invalidate();
      this.#options.changedWindow(null);
    });
  }

  stop(): Effect.Effect<void> {
    const worker = this.#worker;
    this.#worker = null;
    this.invalidate();
    return worker ? Fiber.interrupt(worker) : Effect.void;
  }

  refresh(): void {
    Deferred.doneUnsafe(this.#wake, Effect.void);
    this.#wake = Deferred.makeUnsafe();
  }

  waitForChange(ms: number) {
    return this.#worker ? Effect.raceFirst(Effect.sleep(ms), Deferred.await(this.#changed)) : Effect.sleep(ms);
  }

  #matches(target: AssistantTarget, panel: Rectangle | null) {
    return this.#latest && sameAssistantWindow(this.#latest.target, target) && sameRectangle(this.#latest.panel, panel);
  }

  readonly #poll = Effect.fn("ScreenObservation.poll")(function* (this: ScreenObservation) {
    const options = this.#options;
    const revision = this.#revision;
    const target = yield* options.front();
    if (revision !== this.#revision || !options.allowed()) return false;
    options.changedWindow(target);
    if (!target) {
      this.invalidate();
      return false;
    }
    const panel = options.panel();
    if (this.#latest && !this.#matches(target, panel)) this.invalidate();
    const current = this.#revision;
    const checked = performance.now();
    return yield* Effect.acquireUseRelease(
      options.capture(),
      (image) =>
        Effect.sync(() => {
          if (current !== this.#revision || !options.allowed() || !sameRectangle(panel, options.panel())) return false;
          if (this.#latest && this.#matches(target, panel) && samePicture(this.#latest.image, image)) {
            this.#latest.checked = checked;
            return false;
          }
          this.#latest?.image.bgra.fill(0);
          this.#latest = { image, target, panel, checked };
          if (options.tracking()) options.changedFrame(target, image);
          const changed = this.#changed;
          this.#changed = Deferred.makeUnsafe();
          Deferred.doneUnsafe(changed, Effect.void);
          return true;
        }),
      (image) =>
        Effect.sync(() => {
          if (image !== this.#latest?.image) image.bgra.fill(0);
        }),
    ).pipe(
      Effect.catch((error) => {
        if (!options.allowed() || current !== this.#revision || !sameRectangle(panel, options.panel()))
          return Effect.succeed(false);
        return Effect.fail(error);
      }),
    );
  });

  readonly #watch = Effect.fn("ScreenObservation.watch")(function* (this: ScreenObservation) {
    let delay = SAMPLE_MS;
    while (this.#options.allowed()) {
      const tick = yield* this.#poll().pipe(this.#lock.withPermits(1), Effect.result);
      if (Result.isFailure(tick)) {
        if (!this.#failing) logger.warn("Glide stopped the screen checks after a failure.", toLogValue(tick.failure));
        this.#failing = true;
        return;
      }
      this.#failing = false;
      delay = this.#options.tracking()
        ? tick.success
          ? TRACK_MS
          : Math.min(SAMPLE_MS, delay * 2)
        : tick.success
          ? SAMPLE_MS
          : Math.min(QUIET_MS, delay * 2);
      yield* Effect.raceFirst(Effect.sleep(delay), Deferred.await(this.#wake));
    }
  });

  read<A>(target: AssistantTarget | null, use: (image: ScreenAskImage) => A): Effect.Effect<A, Error> {
    const consume = (image: ScreenAskImage) =>
      Effect.try({
        try: () => use(image),
        catch: () => new Error(sourceText("error.agent.screenCaptureFailed")),
      });
    return this.#lock.withPermits(1)(
      Effect.suspend(() => {
        if (
          this.#latest &&
          target &&
          this.#options.allowed() &&
          this.#matches(target, this.#options.panel()) &&
          performance.now() - this.#latest.checked <= MAX_AGE_MS
        )
          return consume(this.#latest.image);
        this.invalidate();
        return Effect.acquireUseRelease(this.#options.capture(), consume, (image) =>
          Effect.sync(() => image.bgra.fill(0)),
        );
      }),
    );
  }
}
