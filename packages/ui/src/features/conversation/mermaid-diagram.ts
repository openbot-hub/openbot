import { CHAT_MERMAID_FONT_FAMILY, mermaidImageUrl, sizedMermaidSvg } from "@openbot/contracts/chat-preview";
import type { DocumentColorScheme } from "../../document-color-scheme";

type Mermaid = typeof import("mermaid")["default"];

let mermaid: Promise<Mermaid> | undefined;

function loadMermaid(): Promise<Mermaid> {
  mermaid ??= import("mermaid").then(
    ({ default: api }) => {
      initializeMermaid(api, "dark");
      return api;
    },
    (error: unknown) => {
      mermaid = undefined;
      throw error;
    },
  );
  return mermaid;
}

function initializeMermaid(api: Mermaid, scheme: DocumentColorScheme): void {
  api.initialize({
    startOnLoad: false,
    securityLevel: "strict",
    theme: scheme === "light" ? "neutral" : "dark",
    themeVariables: { dropShadow: "none" },
    fontFamily: CHAT_MERMAID_FONT_FAMILY,
    htmlLabels: false,
    suppressErrorRendering: true,
  });
}

export type MermaidDiagram =
  | { status: "ready"; url: string; width: number | undefined; height: number | undefined }
  | { status: "unavailable" }
  | { status: "invalid"; message: string };

const DIAGRAM_CACHE_LIMIT = 100;
const diagramCache = new Map<string, { drawing: Promise<MermaidDiagram>; drawn?: MermaidDiagram }>();
let diagramCount = 0;
let drawing: Promise<unknown> = Promise.resolve();

function diagramKey(source: string, scheme: DocumentColorScheme): string {
  return `${scheme}\n${source}`;
}

export function drawnMermaidDiagram(source: string, scheme: DocumentColorScheme): MermaidDiagram | undefined {
  return diagramCache.get(diagramKey(source, scheme))?.drawn;
}

export function mermaidDiagram(source: string, scheme: DocumentColorScheme): Promise<MermaidDiagram> {
  const key = diagramKey(source, scheme);
  const cached = diagramCache.get(key);
  if (cached) return cached.drawing;
  diagramCount += 1;
  const id = `openbot-mermaid-${diagramCount}`;
  const diagram = drawing.then(() => drawDiagram(id, key, source, scheme));
  drawing = diagram;
  if (diagramCache.size >= DIAGRAM_CACHE_LIMIT) {
    const oldest = diagramCache.keys().next();
    if (!oldest.done) diagramCache.delete(oldest.value);
  }
  const entry: { drawing: Promise<MermaidDiagram>; drawn?: MermaidDiagram } = { drawing: diagram };
  diagramCache.set(key, entry);
  void diagram.then((result) => {
    entry.drawn = result;
  });
  return diagram;
}

async function drawDiagram(
  id: string,
  key: string,
  source: string,
  scheme: DocumentColorScheme,
): Promise<MermaidDiagram> {
  let api: Mermaid;
  try {
    api = await loadMermaid();
  } catch {
    diagramCache.delete(key);
    return { status: "unavailable" };
  }
  try {
    initializeMermaid(api, scheme);
    const { svg } = await api.render(id, source);
    const size = /<svg width="(\d+)" height="(\d+)"/u.exec(sizedMermaidSvg(svg));
    return {
      status: "ready",
      url: mermaidImageUrl(svg),
      width: size ? Number(size[1]) : undefined,
      height: size ? Number(size[2]) : undefined,
    };
  } catch (error) {
    return { status: "invalid", message: mermaidErrorMessage(error) };
  }
}

function mermaidErrorMessage(error: unknown): string {
  const message = error instanceof Error ? error.message : typeof error === "string" ? error : "";
  return message.trim().split("\n").slice(0, 6).join("\n");
}
