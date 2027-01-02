import { createContext, createEffect, createMemo, createSignal, onCleanup, useContext } from "solid-js";

const DEFAULT_SPRING: SpringPhysics = { stiffness: 300, damping: 30 };
const STEP_SECONDS = 1 / 240;
const MAX_FRAME_SECONDS = 1 / 20;
const REST_DISTANCE = 0.05;
const REST_SPEED = 0.5;
const MORPH_MS = 600;
const BISECT_STEPS = 24;

type SpringGoal = Readonly<{ target: number; glide: boolean }>;

export type SpringPhysics = Readonly<{ stiffness: number; damping: number }>;

export type Easing = (progress: number) => number;

export const SOFT_SPRING: SpringPhysics = { stiffness: 180, damping: 28 };

type MorphState<T> = Readonly<{ key: readonly unknown[]; value: T }>;

export type MorphOptions<T> = Readonly<{
  target: () => T;
  trigger: () => readonly unknown[];
  mix: (from: T, to: T, progress: number) => T;
  enabled: () => boolean;
}>;

export const ChartIntro = createContext<boolean>(true, { name: "ChartIntro" });

export function prefersReducedMotion(): boolean {
  return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

export function createSpring(
  target: () => number,
  glide: () => boolean,
  physics: SpringPhysics = DEFAULT_SPRING,
): () => number {
  const [value, setValue] = createSignal<number | null>(null);
  let position = 0;
  let velocity = 0;
  let goal = position;
  let frame = 0;
  let lastTime = 0;
  let wasGliding = false;

  const stop = () => {
    if (frame) cancelAnimationFrame(frame);
    frame = 0;
  };

  const jump = (next: number) => {
    stop();
    position = next;
    velocity = 0;
    setValue(next);
  };

  const tick = (time: number) => {
    let remaining = Math.min((time - lastTime) / 1000, MAX_FRAME_SECONDS);
    lastTime = time;
    while (remaining > 0) {
      const step = Math.min(STEP_SECONDS, remaining);
      velocity += (physics.stiffness * (goal - position) - physics.damping * velocity) * step;
      position += velocity * step;
      remaining -= step;
    }
    if (Math.abs(goal - position) < REST_DISTANCE && Math.abs(velocity) < REST_SPEED) {
      jump(goal);
      return;
    }
    setValue(position);
    frame = requestAnimationFrame(tick);
  };

  createEffect(
    (): SpringGoal => ({ target: target(), glide: glide() }),
    (next) => {
      goal = next.target;
      const entering = !wasGliding;
      wasGliding = next.glide;
      if (entering || !next.glide || prefersReducedMotion()) {
        jump(goal);
        return;
      }
      if (frame) return;
      lastTime = performance.now();
      frame = requestAnimationFrame(tick);
    },
  );
  onCleanup(stop);

  return () => value() ?? target();
}

export function lerp(from: number, to: number, progress: number): number {
  return from + (to - from) * progress;
}

export type MorphPoint = Readonly<{ id?: string | undefined; x: number; y: number | null }>;

export function uniqueRowIds(keys: readonly (string | null)[]): string[] {
  const counts = new Map<string, number>();
  return keys.map((raw, index) => {
    const key = raw ?? `row:${index}`;
    const seen = counts.get(key) ?? 0;
    counts.set(key, seen + 1);
    return seen === 0 ? key : `${key}#${seen}`;
  });
}

function samplePointAt(points: readonly MorphPoint[], position: number): MorphPoint | undefined {
  if (points.length === 0) return undefined;
  if (points.length === 1) return points[0];
  const clamped = Math.max(0, Math.min(points.length - 1, position));
  const low = Math.floor(clamped);
  const high = Math.min(points.length - 1, Math.ceil(clamped));
  const left = points[low];
  const right = points[high];
  if (!left) return right;
  if (!right || low === high) return left;
  const fraction = clamped - low;
  if (left.y === null || right.y === null) return fraction < 0.5 ? left : right;
  return {
    x: lerp(left.x, right.x, fraction),
    y: lerp(left.y, right.y, fraction),
  };
}

export function mixPoints<T extends MorphPoint>(
  fromPoints: readonly T[] | undefined,
  toPoints: readonly T[],
  fromBaseline: number,
  progress: number,
): T[] {
  const byId = new Map<string, T>();
  if (fromPoints) {
    for (const point of fromPoints) {
      if (point.id !== undefined) byId.set(point.id, point);
    }
  }
  const sourceLast = (fromPoints?.length ?? 0) - 1;
  const targetLast = Math.max(1, toPoints.length - 1);
  return toPoints.map((point, index) => {
    if (point.y === null) return point;
    const matched = point.id !== undefined ? byId.get(point.id) : undefined;
    const previous =
      matched ??
      (fromPoints && fromPoints.length > 0
        ? fromPoints.length === toPoints.length
          ? fromPoints[index]
          : samplePointAt(fromPoints, (index / targetLast) * Math.max(0, sourceLast))
        : undefined);
    return {
      ...point,
      x: lerp(previous?.x ?? point.x, point.x, progress),
      y: lerp(previous?.y ?? fromBaseline, point.y, progress),
    };
  });
}

export function createMorph<T>(options: MorphOptions<T>): () => T {
  const [now, setNow] = createSignal(0);
  let from: T | undefined;
  let start = 0;
  let frame = 0;

  const tick = (time: number) => {
    setNow(time);
    frame = time - start < MORPH_MS ? requestAnimationFrame(tick) : 0;
  };

  const state = createMemo((previous: MorphState<T> | undefined): MorphState<T> => {
    const key = options.trigger();
    const to = options.target();
    if (previous && !sameItems(previous.key, key) && options.enabled() && !prefersReducedMotion()) {
      from = previous.value;
      start = performance.now();
      if (!frame) frame = requestAnimationFrame(tick);
    }
    if (from === undefined) return { key, value: to };
    const progress = (now() - start) / MORPH_MS;
    if (progress >= 1) {
      from = undefined;
      return { key, value: to };
    }
    return { key, value: options.mix(from, to, easeOut(Math.max(0, progress))) };
  });
  onCleanup(() => cancelAnimationFrame(frame));

  return () => state().value;
}

export function createIntro(ready: () => boolean, duration: number): () => boolean {
  if (!useContext(ChartIntro) || prefersReducedMotion()) return () => false;
  const [running, setRunning] = createSignal(true);
  let timer: ReturnType<typeof setTimeout> | undefined;
  createEffect(ready, (isReady) => {
    if (!isReady || timer !== undefined) return;
    timer = setTimeout(() => setRunning(false), duration);
  });
  onCleanup(() => clearTimeout(timer));
  return running;
}

export function cubicBezier(x1: number, y1: number, x2: number, y2: number): Easing {
  const curve = (a: number, b: number, s: number) => 3 * a * s * (1 - s) ** 2 + 3 * b * s * s * (1 - s) + s ** 3;
  return (progress) => {
    if (progress <= 0) return 0;
    if (progress >= 1) return 1;
    let low = 0;
    let high = 1;
    let s = progress;
    for (let step = 0; step < BISECT_STEPS; step += 1) {
      if (curve(x1, x2, s) < progress) low = s;
      else high = s;
      s = (low + high) / 2;
    }
    return curve(y1, y2, s);
  };
}

export const REVEAL_EASE = cubicBezier(0.85, 0, 0.15, 1);

export function tweenAt(elapsed: number, delay: number, duration: number, ease: Easing): number {
  if (elapsed === Number.POSITIVE_INFINITY) return 1;
  return ease(Math.min(1, Math.max(0, (elapsed - delay) / duration)));
}

export function springAt(elapsed: number, delay: number, physics: SpringPhysics): number {
  if (elapsed === Number.POSITIVE_INFINITY) return 1;
  const seconds = (elapsed - delay) / 1000;
  if (seconds <= 0) return 0;
  const natural = Math.sqrt(physics.stiffness);
  const ratio = physics.damping / (2 * natural);
  if (ratio >= 1) return 1 - Math.exp(-natural * seconds) * (1 + natural * seconds);
  const damped = natural * Math.sqrt(1 - ratio * ratio);
  const decay = Math.exp(-ratio * natural * seconds);
  return 1 - decay * (Math.cos(damped * seconds) + ((ratio * natural) / damped) * Math.sin(damped * seconds));
}

export function createEnterClock(
  ready: () => boolean,
  duration: () => number,
  enabled: () => boolean = () => true,
): () => number {
  const intro = useContext(ChartIntro);
  const [elapsed, setElapsed] = createSignal(!intro || prefersReducedMotion() ? Number.POSITIVE_INFINITY : 0);
  let frame = 0;
  let total = 0;
  let start = 0;
  let started = false;

  const tick = (time: number) => {
    const next = time - start;
    if (next >= total) {
      frame = 0;
      setElapsed(Number.POSITIVE_INFINITY);
      return;
    }
    setElapsed(next);
    frame = requestAnimationFrame(tick);
  };

  createEffect(
    () => ({ ready: ready(), enabled: enabled(), total: duration() }),
    (state) => {
      if (started || !state.ready) return;
      started = true;
      total = state.total;
      if (!intro || !state.enabled || prefersReducedMotion()) {
        setElapsed(Number.POSITIVE_INFINITY);
        return;
      }
      start = performance.now();
      frame = requestAnimationFrame(tick);
    },
  );
  onCleanup(() => cancelAnimationFrame(frame));

  return elapsed;
}

function easeOut(progress: number): number {
  return 1 - (1 - progress) ** 5;
}

function sameItems(left: readonly unknown[], right: readonly unknown[]): boolean {
  return left.length === right.length && left.every((item, index) => item === right[index]);
}
