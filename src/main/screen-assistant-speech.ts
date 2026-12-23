import { SCREEN_ASSISTANT_QUEUE_LIMIT, type ScreenAssistantCommand } from "@openbot/contracts/ipc";
import { Effect, Fiber } from "effect";
import type { Point } from "electron";
import type { ScreenAssistantOptions } from "./screen-assistant";
import type { AnnotationSurface } from "./screen-assistant-annotation";
import { PreparedScreenControls } from "./screen-assistant-controls";
import { type AssistantTarget, sameAssistantWindow } from "./screen-assistant-desktop";

interface VoicePosition {
  point: Point;
  window: AssistantTarget | null;
  expires: ReturnType<typeof setTimeout>;
}

export class ScreenSpeech {
  readonly #options: ScreenAssistantOptions;
  readonly #positions = new Map<number, VoicePosition>();
  readonly controls: PreparedScreenControls;
  #worker: Fiber.Fiber<void> | null = null;
  #window: AssistantTarget | null = null;

  constructor(options: ScreenAssistantOptions) {
    this.#options = options;
    this.controls = new PreparedScreenControls(
      options.desktop,
      () => options.sharing() && !!options.observe?.() && !options.desktop.stopped(),
    );
  }

  forget(id: number) {
    const saved = this.#positions.get(id);
    if (!saved) return;
    clearTimeout(saved.expires);
    this.#positions.delete(id);
  }

  changedWindow(target: AssistantTarget | null) {
    this.controls.changedWindow(target);
    for (const [id, saved] of this.#positions) {
      if (saved.window && (!target || !sameAssistantWindow(saved.window, target))) this.forget(id);
    }
    this.#window = target;
  }

  signal({ phase, utteranceId }: Extract<ScreenAssistantCommand, { kind: "speech" }>, ready: boolean) {
    this.forget(utteranceId);
    if (phase === "cancel" || !this.#options.sharing()) {
      this.controls.clear(utteranceId);
      return;
    }
    if (phase === "end") {
      if (this.#positions.size >= SCREEN_ASSISTANT_QUEUE_LIMIT + 2) return;
      this.#positions.set(utteranceId, {
        point: { ...this.#options.surface.cursor() },
        window: this.#window,
        expires: setTimeout(() => this.forget(utteranceId), 30_000),
      });
      return;
    }
    if (!ready || !this.#options.observe?.()) return;
    const worker = Effect.runFork(this.controls.prepare(utteranceId));
    this.#worker = worker;
    worker.addObserver(() => {
      if (this.#worker === worker) this.#worker = null;
    });
  }

  surface(utteranceId: number | undefined): AnnotationSurface {
    const surface = this.#options.surface;
    if (utteranceId === undefined) return surface;
    const position = this.#positions.get(utteranceId);
    this.forget(utteranceId);
    return { ...surface, cursor: () => position?.point ?? { x: Number.NaN, y: Number.NaN } };
  }

  stop() {
    this.controls.clear();
    this.#window = null;
    for (const id of this.#positions.keys()) this.forget(id);
    const worker = this.#worker;
    this.#worker = null;
    return worker ? Fiber.interrupt(worker) : Effect.void;
  }
}
