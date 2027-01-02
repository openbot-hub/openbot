import type { ChatChartRow } from "./chat-chart";

export type SunburstNode = Readonly<{
  key: string;
  label: string;
  path: string;
  parent: string | null;
  depth: number;
  root: number;
  order: number;
  value: number;
  from: number;
  to: number;
  leaf: boolean;
}>;

type Branch = { label: string; value: number; children: Map<string, Branch> };

const SEPARATOR = " / ";
const MAX_LEVELS = 4;

function branch(label: string): Branch {
  return { label, value: 0, children: new Map() };
}

function pathLevels(label: string): string[] {
  const names = label
    .split(SEPARATOR)
    .map((name) => name.trim())
    .filter((name) => name !== "");
  return [
    ...names.slice(0, MAX_LEVELS - 1),
    ...(names.length >= MAX_LEVELS ? [names.slice(MAX_LEVELS - 1).join(SEPARATOR)] : []),
  ];
}

export function sunburstNodes(rows: readonly ChatChartRow[]): SunburstNode[] {
  const top = branch("");
  for (const [label, value] of rows) {
    if (typeof value !== "number" || value <= 0) continue;
    let place = top;
    place.value += value;
    for (const name of pathLevels(String(label ?? ""))) {
      const child = place.children.get(name) ?? branch(name);
      place.children.set(name, child);
      child.value += value;
      place = child;
    }
  }
  if (top.value <= 0) return [];
  const nodes: SunburstNode[] = [];
  const visit = (place: Branch, parent: SunburstNode | null, from: number) => {
    let start = from;
    const children = [...place.children.values()].toSorted((a, b) => b.value - a.value);
    for (const [order, child] of children.entries()) {
      const end = start + child.value / top.value;
      const path = parent ? `${parent.path}${SEPARATOR}${child.label}` : child.label;
      const node: SunburstNode = {
        key: path,
        label: child.label,
        path,
        parent: parent?.key ?? null,
        depth: (parent?.depth ?? 0) + 1,
        root: parent?.root ?? order,
        order,
        value: child.value,
        from: start,
        to: end,
        leaf: child.children.size === 0,
      };
      nodes.push(node);
      visit(child, node, start);
      start = end;
    }
  };
  visit(top, null, 0);
  return nodes;
}
