import type { ChatChartRow } from "./chat-chart";

export type TreemapPart = Readonly<{ key: string; label: string; value: number }>;

export type TreemapGroup = Readonly<{
  key: string;
  label: string;
  value: number;
  named: boolean;
  parts: readonly TreemapPart[];
}>;

export type TreemapBox = Readonly<{ x: number; y: number; width: number; height: number }>;

const SEPARATOR = " / ";

export function treemapGroups(rows: readonly ChatChartRow[]): TreemapGroup[] {
  const groups = new Map<string, { label: string; named: boolean; parts: TreemapPart[] }>();
  for (const [index, [label, value]] of rows.entries()) {
    if (typeof value !== "number" || value <= 0) continue;
    const name = String(label ?? "").trim();
    const at = name.indexOf(SEPARATOR);
    const named = at > 0;
    const group = named ? name.slice(0, at).trim() : name;
    const key = named ? `group:${group}` : `row:${index}`;
    const entry = groups.get(key) ?? { label: group, named, parts: [] };
    entry.parts.push({
      key: `${key}:${index}`,
      label: named ? name.slice(at + SEPARATOR.length).trim() : name,
      value,
    });
    groups.set(key, entry);
  }
  return [...groups]
    .map(([key, entry]) => ({
      key,
      label: entry.label,
      named: entry.named,
      value: entry.parts.reduce((sum, part) => sum + part.value, 0),
      parts: entry.parts.toSorted((a, b) => b.value - a.value),
    }))
    .toSorted((a, b) => b.value - a.value);
}

function worstRatio(areas: readonly number[], side: number): number {
  const sum = areas.reduce((total, size) => total + size, 0);
  const depth = sum / side;
  return Math.max(...areas.map((size) => Math.max((depth * depth) / size, size / (depth * depth))));
}

export function treemapBoxes(values: readonly number[], frame: TreemapBox): TreemapBox[] {
  const total = values.reduce((sum, value) => sum + value, 0);
  if (total <= 0 || frame.width <= 0 || frame.height <= 0) return values.map(() => ({ ...frame, width: 0, height: 0 }));
  const scale = (frame.width * frame.height) / total;
  const boxes: TreemapBox[] = [];
  let { x, y, width, height } = frame;
  let next = 0;
  while (next < values.length) {
    const side = Math.max(Math.min(width, height), Number.EPSILON);
    const strip = [(values[next] ?? 0) * scale];
    let end = next + 1;
    while (end < values.length) {
      const wider = [...strip, (values[end] ?? 0) * scale];
      if (worstRatio(wider, side) > worstRatio(strip, side)) break;
      strip.push((values[end] ?? 0) * scale);
      end += 1;
    }
    const depth = strip.reduce((sum, size) => sum + size, 0) / side;
    let offset = 0;
    for (const size of strip) {
      const length = size / Math.max(depth, Number.EPSILON);
      boxes.push(
        width >= height
          ? { x, y: y + offset, width: depth, height: length }
          : { x: x + offset, y, width: length, height: depth },
      );
      offset += length;
    }
    if (width >= height) {
      x += depth;
      width = Math.max(0, width - depth);
    } else {
      y += depth;
      height = Math.max(0, height - depth);
    }
    next = end;
  }
  return boxes;
}

export function insetTreemapBox(box: TreemapBox, left: number, top: number, right = left, bottom = left): TreemapBox {
  return {
    x: box.x + left,
    y: box.y + top,
    width: Math.max(0, box.width - left - right),
    height: Math.max(0, box.height - top - bottom),
  };
}
