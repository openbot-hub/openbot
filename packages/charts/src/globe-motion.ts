import { createSignal, onCleanup } from "solid-js";
import { prefersReducedMotion, REVEAL_EASE } from "./chart-motion";
import type { LonLat } from "./world-map";

const MAX_LATITUDE = 72;
const FULL_TURN = 360;
const COAST_MS = 420;
const COAST_STOP = 0.004;
const SAMPLE_MS = 90;

type DragSample = Readonly<{ time: number; lon: number; lat: number }>;

function wrapLongitude(lon: number): number {
  return ((((lon + FULL_TURN / 2) % FULL_TURN) + FULL_TURN) % FULL_TURN) - FULL_TURN / 2;
}

function inReach([lon, lat]: LonLat): LonLat {
  return [wrapLongitude(lon), Math.min(MAX_LATITUDE, Math.max(-MAX_LATITUDE, lat))];
}

export function createGlobeTurn(start: LonLat) {
  const [center, setCenter] = createSignal<LonLat>(inReach(start));
  let place = inReach(start);
  let frame = 0;
  let samples: DragSample[] = [];

  const stop = () => {
    cancelAnimationFrame(frame);
    frame = 0;
  };
  const moveTo = (next: LonLat) => {
    place = inReach(next);
    setCenter(place);
  };
  const turnTo = (target: LonLat, duration: number) => {
    stop();
    if (duration <= 0 || prefersReducedMotion()) {
      moveTo(target);
      return;
    }
    const from = place;
    const to = inReach(target);
    const turn = wrapLongitude(to[0] - from[0]);
    const began = performance.now();
    const step = (time: number) => {
      const progress = Math.min(1, Math.max(0, (time - began) / duration));
      const eased = REVEAL_EASE(progress);
      moveTo([from[0] + turn * eased, from[1] + (to[1] - from[1]) * eased]);
      frame = progress < 1 ? requestAnimationFrame(step) : 0;
    };
    frame = requestAnimationFrame(step);
  };
  const dragBy = (lon: number, lat: number) => {
    stop();
    const time = performance.now();
    samples = [...samples.filter((sample) => time - sample.time < SAMPLE_MS), { time, lon, lat }];
    moveTo([place[0] + lon, place[1] + lat]);
  };
  const release = () => {
    const now = performance.now();
    const recent = samples.filter((sample) => now - sample.time < SAMPLE_MS);
    samples = [];
    if (recent.length === 0 || prefersReducedMotion()) return;
    let speedLon = recent.reduce((sum, sample) => sum + sample.lon, 0) / SAMPLE_MS;
    let speedLat = recent.reduce((sum, sample) => sum + sample.lat, 0) / SAMPLE_MS;
    let last = now;
    const step = (time: number) => {
      const elapsed = Math.max(0, time - last);
      last = time;
      moveTo([place[0] + speedLon * elapsed, place[1] + speedLat * elapsed]);
      const decay = Math.exp(-elapsed / COAST_MS);
      speedLon *= decay;
      speedLat *= decay;
      frame = Math.hypot(speedLon, speedLat) > COAST_STOP ? requestAnimationFrame(step) : 0;
    };
    frame = requestAnimationFrame(step);
  };
  onCleanup(stop);

  return { center, moveTo, turnTo, dragBy, release, stop };
}
