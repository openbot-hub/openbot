import { Deferred, Effect } from "effect";
import type { Point } from "electron";
import { localButtons, type ScreenButton } from "./screen-assistant-buttons";
import { type AssistantTarget, type ScreenAssistantDesktop, sameAssistantWindow } from "./screen-assistant-desktop";

type Desktop = Pick<ScreenAssistantDesktop, "front" | "buttons" | "available">;

interface Preparation {
  utteranceId: number;
  expires: number;
  cancelled: Deferred.Deferred<void>;
  target: AssistantTarget | null | undefined;
  buttons: ScreenButton[];
}

const PREPARATION_MS = 3_000;

export class PreparedScreenControls {
  readonly #desktop: Desktop;
  readonly #allowed: () => boolean;
  #current: Preparation | null = null;
  #expiry: ReturnType<typeof setTimeout> | undefined;

  constructor(desktop: Desktop, allowed: () => boolean) {
    this.#desktop = desktop;
    this.#allowed = allowed;
  }

  #discardButtons(request: Preparation) {
    if (this.#current !== request) return;
    clearTimeout(this.#expiry);
    this.#expiry = undefined;
    request.buttons = [];
    Deferred.doneUnsafe(request.cancelled, Effect.void);
  }

  #invalidate(request: Preparation) {
    request.target = null;
    this.#discardButtons(request);
  }

  #usable(request: Preparation) {
    if (this.#current !== request || request.target === null) return false;
    if (this.#allowed() && this.#desktop.available()) return true;
    this.#invalidate(request);
    return false;
  }

  clear(utteranceId?: number) {
    const request = this.#current;
    if (!request || (utteranceId !== undefined && request.utteranceId !== utteranceId)) return;
    this.#invalidate(request);
    this.#current = null;
  }

  changedWindow(target: AssistantTarget | null) {
    const request = this.#current;
    if (!request || !this.#usable(request)) return;
    if (!target || (request.target && !sameAssistantWindow(request.target, target))) return this.#invalidate(request);
    request.target ??= target;
  }

  prepare(utteranceId: number): Effect.Effect<void> {
    if (this.#current?.utteranceId === utteranceId) return Effect.void;
    this.clear();
    if (!this.#allowed() || !this.#desktop.available()) return Effect.void;
    const request: Preparation = {
      utteranceId,
      expires: performance.now() + PREPARATION_MS,
      cancelled: Deferred.makeUnsafe(),
      target: undefined,
      buttons: [],
    };
    this.#current = request;
    this.#expiry = setTimeout(() => {
      if (this.#usable(request)) this.#discardButtons(request);
    }, PREPARATION_MS);
    return this.#read(request).pipe(
      Effect.raceFirst(Deferred.await(request.cancelled)),
      Effect.catch(() => Effect.sync(() => this.#invalidate(request))),
    );
  }

  readonly #read = Effect.fn("ScreenAssistant.prepareControls")(function* (
    this: PreparedScreenControls,
    request: Preparation,
  ) {
    if (!this.#usable(request) || performance.now() >= request.expires) return;
    const target = yield* this.#desktop.front();
    if (this.#current !== request) return;
    this.changedWindow(target);
    if (!target || request.target === null || performance.now() >= request.expires) return;
    const buttons = yield* this.#desktop.buttons(target);
    if (!this.#usable(request) || performance.now() >= request.expires) return;
    request.buttons = buttons.filter((button) => localButtons(buttons, [button.name], () => true)[0] === button);
  });

  take(
    utteranceId: number | undefined,
    target: AssistantTarget,
    labels: readonly string[],
    visible: (point: Point) => boolean,
  ): ScreenButton[] | null {
    const request = this.#current;
    if (!request || request.utteranceId !== utteranceId) return [];
    const valid = this.#usable(request) && (!request.target || sameAssistantWindow(request.target, target));
    const { buttons } = request;
    this.clear(utteranceId);
    if (!valid) return null;
    if (performance.now() >= request.expires) return [];
    const selected = localButtons(buttons, labels, () => true);
    return selected.every((button) => visible(button.center)) ? selected : null;
  }
}
