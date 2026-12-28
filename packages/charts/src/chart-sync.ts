import { createEffect, createMemo, createSignal, createUniqueId, onCleanup, type Signal } from "solid-js";
import type { ChartX } from "./chart-types";

type SyncPoint = Readonly<{ source: string; key: string }>;

const groups = new Map<string, Signal<SyncPoint | null>>();
const writers = new Map<string, string>();

function syncGroup(id: string): Signal<SyncPoint | null> {
  const existing = groups.get(id);
  if (existing) return existing;
  const created = createSignal<SyncPoint | null>(null);
  groups.set(id, created);
  return created;
}

const ISO_DAY = /^\d{4}-\d{2}-\d{2}$/u;
const ISO_MONTH = /^\d{4}-\d{2}$/u;

function localDayKey(date: Date): string {
  const year = String(date.getFullYear()).padStart(4, "0");
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `d:${year}-${month}-${day}`;
}

export function xKey(value: ChartX | null): string | null {
  if (value === null) return null;
  if (value instanceof Date) {
    if (
      value.getHours() === 0 &&
      value.getMinutes() === 0 &&
      value.getSeconds() === 0 &&
      value.getMilliseconds() === 0
    ) {
      return localDayKey(value);
    }
    return `t:${value.getTime()}`;
  }
  if (typeof value === "number") return `n:${value}`;
  if (ISO_DAY.test(value)) return `d:${value}`;
  if (ISO_MONTH.test(value)) return `d:${value}-01`;
  return `s:${value}`;
}

export function createChartSync(
  syncId: () => string | undefined,
  rowKeys: () => readonly (string | null)[],
  ownIndex: () => number | null,
): () => number | null {
  const source = createUniqueId();

  const followed = createMemo(() => {
    const id = syncId();
    if (id === undefined) return null;
    const point = syncGroup(id)[0]();
    if (!point || point.source === source) return null;
    const index = rowKeys().indexOf(point.key);
    return index < 0 ? null : index;
  });

  const release = (id: string | undefined) => {
    if (id === undefined || writers.get(id) !== source) return;
    writers.delete(id);
    syncGroup(id)[1](null);
  };

  const publish = (id: string, key: string) => {
    writers.set(id, source);
    syncGroup(id)[1]({ source, key });
  };

  let lastId: string | undefined;
  createEffect(
    () => {
      const index = ownIndex();
      return { id: syncId(), key: index === null ? null : (rowKeys()[index] ?? null) };
    },
    (next) => {
      if (lastId !== next.id) release(lastId);
      lastId = next.id;
      if (next.id === undefined) return;
      if (next.key === null) release(next.id);
      else publish(next.id, next.key);
    },
  );
  onCleanup(() => release(lastId));

  return followed;
}
