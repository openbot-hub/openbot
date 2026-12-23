import type { Rectangle } from "electron";

interface Point {
  x: number;
  y: number;
}

interface Size {
  width: number;
  height: number;
}

const GRID = 1_000;

export function holdsPoint(bounds: Rectangle, { x, y }: Point): boolean {
  return x >= bounds.x && y >= bounds.y && x < bounds.x + bounds.width && y < bounds.y + bounds.height;
}

export function rectangleCenter({ x, y, width, height }: Rectangle): Point {
  return { x: x + width / 2, y: y + height / 2 };
}

export function rectanglesOverlap(a: Rectangle, b: Rectangle): boolean {
  return a.x < b.x + b.width && b.x < a.x + a.width && a.y < b.y + b.height && b.y < a.y + a.height;
}

export function sameRectangle(a: Rectangle | null, b: Rectangle | null): boolean {
  return a?.x === b?.x && a?.y === b?.y && a?.width === b?.width && a?.height === b?.height;
}

export function gridToDesktop(display: Rectangle, { x, y }: Point): Point {
  return { x: display.x + (display.width * x) / GRID, y: display.y + (display.height * y) / GRID };
}

export function desktopToGrid(display: Rectangle, { x, y }: Point): Point {
  return { x: (GRID * (x - display.x)) / display.width, y: (GRID * (y - display.y)) / display.height };
}

export function gridToImage({ width, height }: Size, { x, y }: Point): Point {
  return { x: Math.round((x * width) / GRID), y: Math.round((y * height) / GRID) };
}
