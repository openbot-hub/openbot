import type { WindowDrawing } from "./window-drawing";

const HANDOFF_MS = 1000;

interface LayersRun {
  drawing: WindowDrawing;
  startedAt: number;
  timelineStart: number | undefined;
  waiting: Set<object>;
  screens: Set<object>;
  leaving: boolean;
}

export interface LayersSeat {
  drawing: WindowDrawing;
  age: () => number;
  timelineStart: () => number | undefined;
  startTimeline: (time: number) => void;
  alone: () => boolean;
  handOver: () => void;
  land: () => void;
  leave: () => void;
}

const shared: { run: LayersRun | undefined; lastLeft: number } = {
  run: undefined,
  lastLeft: Number.NEGATIVE_INFINITY,
};

export function takeLayersSeat(drawing: WindowDrawing): LayersSeat {
  const now = performance.now();
  const last = shared.run;
  const recent = last && (last.screens.size > 0 || now - shared.lastLeft <= HANDOFF_MS);
  const run: LayersRun =
    last && recent && !last.leaving
      ? last
      : {
          drawing,
          startedAt: now,
          timelineStart: undefined,
          waiting: new Set(),
          screens: new Set(),
          leaving: false,
        };
  shared.run = run;
  const token = {};
  run.screens.add(token);
  run.waiting.add(token);
  return {
    drawing: run.drawing,
    age: () => performance.now() - run.startedAt,
    timelineStart: () => run.timelineStart,
    startTimeline: (time) => {
      run.timelineStart ??= time;
    },
    alone: () => run.waiting.size === 1 && run.waiting.has(token),
    handOver: () => {
      run.waiting.delete(token);
    },
    land: () => {
      run.leaving = true;
    },
    leave: () => {
      run.screens.delete(token);
      run.waiting.delete(token);
      shared.lastLeft = performance.now();
    },
  };
}
