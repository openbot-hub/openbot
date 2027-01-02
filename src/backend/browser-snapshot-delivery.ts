import type { BrowserElement, BrowserSnapshot } from "@openbot/contracts/ipc";
import { SNAPSHOT_ELEMENTS_INCOMPLETE_NOTE } from "./browser-cdp-snapshot";
import { splitsSurrogatePair } from "./model-text-limit";

const TEXT_CONTEXT_WORDS = 6;
const MAX_TEXT_EDITS = 600;
export const MAX_DELIVERED_SNAPSHOT_BYTES = 32 * 1024;
const DEFAULT_MAX_NAME_CHARS = 240;
const STAGE1_NAME_CHARS = 120;
const STAGE1_VALUE_CHARS = 300;
const STAGE1_DESCRIPTION_CHARS = 120;
const STAGE2_TEXT_LIMITS = [10_000, 4_000] as const;

const DEFAULT_FALSE_STATES = new Set(["disabled:false", "focused:false", "readonly:false", "required:false"]);

export interface SnapshotReader {
  threadId: string;
  turnId: string;
  full: boolean;
}

interface ElementBodyOptions {
  mainUrl?: string;
  hoistedFrames?: Readonly<Record<string, string>> | undefined;
  maxNameChars?: number;
  maxValueChars?: number;
  maxDescriptionChars?: number;
}

interface DeliveredElement {
  ref: string;
  body: string;
}

export interface DeliveredSnapshot {
  threadId: string;
  turnId: string;
  revision: number;
  url: string;
  loading: boolean;
  truncated: boolean;
  focus: BrowserSnapshot["focus"];
  elements: ReadonlyMap<string, DeliveredElement>;
  frames?: Readonly<Record<string, string>>;
  text: string;
}

interface TextChange {
  before: string;
  removed?: string;
  added?: string;
}

interface SnapshotDiff {
  since: number;
  unchanged: number;
  added?: string[];
  changed?: string[];
  removed?: string[];
  textChanges?: TextChange[];
}

type CompactSnapshotBase = Omit<BrowserSnapshot, "elements">;

type DiffSnapshotBase = Omit<
  CompactSnapshotBase,
  "text" | "loading" | "truncated" | "focus" | "diagnostics" | "actions"
> & {
  loading?: boolean;
  truncated?: boolean;
  focus?: BrowserSnapshot["focus"];
  diagnostics?: BrowserSnapshot["diagnostics"];
  actions?: BrowserSnapshot["actions"];
};

export type FullSnapshotPayload = CompactSnapshotBase & {
  elements: string[];
  frames?: Readonly<Record<string, string>>;
};
type DiffSnapshotPayload = DiffSnapshotBase & {
  text?: string;
  frames?: Readonly<Record<string, string>>;
  diff: SnapshotDiff;
};
export type DeliveredSnapshotPayload = FullSnapshotPayload | DiffSnapshotPayload;

const ROLE_TAGS: Readonly<Record<string, readonly string[]>> = {
  button: ["button"],
  link: ["a"],
  textbox: ["input", "textarea"],
  searchbox: ["input"],
  combobox: ["input"],
  checkbox: ["input"],
  radio: ["input"],
  slider: ["input"],
  spinbutton: ["input"],
  option: ["option"],
  img: ["img"],
};

function safeSlice(text: string, end: number): string {
  if (end <= 0) return "";
  if (end >= text.length) return text;
  return text.slice(0, splitsSurrogatePair(text, end) ? end - 1 : end);
}

function clipField(text: string, limit: number): string {
  if (text.length <= limit) return text;
  return limit <= 1 ? safeSlice(text, limit) : `${safeSlice(text, limit - 1)}…`;
}

function redactedMainUrl(value: string): string {
  if (!value) return "";
  try {
    const url = new URL(value);
    url.username = "";
    url.password = "";
    url.search = "";
    url.hash = "";
    return url.toString();
  } catch {
    return value;
  }
}

function refTarget(ref: string): string | null {
  const first = ref.indexOf(":");
  if (first < 0) return null;
  const second = ref.indexOf(":", first + 1);
  return second < 0 ? null : ref.slice(first + 1, second);
}

function isSubframe(element: BrowserElement, mainUrl?: string): boolean {
  const { frame } = element;
  if (!frame) return false;
  const target = refTarget(element.ref);
  if (target !== null && target !== "main") return true;
  if (mainUrl !== undefined) {
    if (frame.url !== "" && frame.url !== mainUrl) return true;
    if (target === null && frame.url === "" && frame.id !== "main") return true;
    return false;
  }
  return frame.url !== "" || (target === null && frame.id !== "main");
}

function hoistedFrames(
  elements: readonly BrowserElement[],
  mainUrl: string,
): Readonly<Record<string, string>> | undefined {
  const urlCounts = new Map<string, number>();
  const idUrls = new Map<string, string | null>();
  for (const element of elements) {
    const { frame } = element;
    if (!frame || frame.url === "" || !isSubframe(element, mainUrl)) continue;
    urlCounts.set(frame.url, (urlCounts.get(frame.url) ?? 0) + 1);
    const existing = idUrls.get(frame.id);
    if (existing === undefined) idUrls.set(frame.id, frame.url);
    else if (existing !== frame.url) idUrls.set(frame.id, null);
  }
  const frames: Record<string, string> = {};
  for (const [id, url] of idUrls) {
    if (url !== null && (urlCounts.get(url) ?? 0) >= 2) frames[id] = url;
  }
  return Object.keys(frames).length > 0 ? frames : undefined;
}

function usedFrames(
  elements: readonly BrowserElement[],
  count: number,
  frames: Readonly<Record<string, string>> | undefined,
): Readonly<Record<string, string>> | undefined {
  if (!frames) return undefined;
  if (count >= elements.length) return frames;
  const kept: Record<string, string> = {};
  for (let index = 0; index < count; index++) {
    const id = elements[index]?.frame?.id;
    if (id !== undefined && Object.hasOwn(frames, id)) kept[id] = frames[id] ?? "";
  }
  return Object.keys(kept).length > 0 ? kept : undefined;
}

function elementLine(element: BrowserElement, options?: ElementBodyOptions): string {
  return `${element.ref} ${elementBody(element, options)}`;
}

export function elementBody(element: BrowserElement, options?: ElementBodyOptions): string {
  const focused = element.states.includes("focused:true");
  const maxNameChars = options?.maxNameChars ?? DEFAULT_MAX_NAME_CHARS;
  const name = !focused ? clipField(element.name, maxNameChars) : element.name;
  const tokens: string[] = [];
  if (element.role) tokens.push(element.role);
  tokens.push(JSON.stringify(name));
  if (!element.role || !ROLE_TAGS[element.role]?.includes(element.tag)) tokens.push(`<${element.tag}>`);
  const value =
    element.value !== null && !focused && options?.maxValueChars !== undefined
      ? clipField(element.value, options.maxValueChars)
      : element.value;
  const description =
    element.description && !focused && options?.maxDescriptionChars !== undefined
      ? clipField(element.description, options.maxDescriptionChars)
      : element.description;
  if (value !== null && value !== "") tokens.push(`value=${JSON.stringify(value)}`);
  if (description) tokens.push(`description=${JSON.stringify(description)}`);
  for (const state of element.states) {
    if (!DEFAULT_FALSE_STATES.has(state)) tokens.push(state);
  }
  const { bounds, frame } = element;
  if (bounds) tokens.push(`bounds=${bounds.x},${bounds.y},${bounds.width},${bounds.height}`);
  if (frame && isSubframe(element, options?.mainUrl)) {
    tokens.push(`frame=${frame.id}`);
    const hoisted = options?.hoistedFrames;
    if (!hoisted || !Object.hasOwn(hoisted, frame.id) || hoisted[frame.id] !== frame.url)
      tokens.push(`frameUrl=${JSON.stringify(frame.url)}`);
  }
  return tokens.join(" ");
}

function compactSnapshotBase(
  snapshot: BrowserSnapshot,
  overrides?: {
    text?: string;
    truncated?: boolean;
    diagnostics?: BrowserSnapshot["diagnostics"];
    actions?: BrowserSnapshot["actions"];
    siteMemories?: BrowserSnapshot["siteMemories"];
  },
): CompactSnapshotBase {
  const { elements: _elements, siteMemories: rawSiteMemories, ...rest } = snapshot;
  const siteMemories = overrides?.siteMemories !== undefined ? overrides.siteMemories : rawSiteMemories;
  return {
    ...rest,
    ...(siteMemories && siteMemories.length > 0 ? { siteMemories } : {}),
    ...(overrides?.text !== undefined ? { text: overrides.text } : {}),
    ...(overrides?.truncated !== undefined ? { truncated: overrides.truncated } : {}),
    ...(overrides?.diagnostics !== undefined ? { diagnostics: overrides.diagnostics } : {}),
    ...(overrides?.actions !== undefined ? { actions: overrides.actions } : {}),
  };
}

function payloadBytes(payload: DeliveredSnapshotPayload): number {
  return Buffer.byteLength(JSON.stringify(payload), "utf8");
}

export function fullSnapshotPayload(snapshot: BrowserSnapshot): FullSnapshotPayload {
  const mainUrl = redactedMainUrl(snapshot.url);
  const allFrames = hoistedFrames(snapshot.elements, mainUrl);
  let elements = snapshot.elements.map((element) => elementLine(element, { mainUrl, hoistedFrames: allFrames }));
  let text = snapshot.text;
  let truncated = snapshot.truncated;
  let diagnostics = snapshot.diagnostics;
  let actions = snapshot.actions;
  const siteMemories = snapshot.siteMemories ? [...snapshot.siteMemories] : undefined;
  const build = (): FullSnapshotPayload => {
    const frames = usedFrames(snapshot.elements, elements.length, allFrames);
    return {
      ...compactSnapshotBase(snapshot, { text, truncated, diagnostics, actions, siteMemories }),
      ...(frames ? { frames } : {}),
      elements,
    };
  };
  let payload = build();
  if (payloadBytes(payload) <= MAX_DELIVERED_SNAPSHOT_BYTES) return payload;
  elements = snapshot.elements.map((element) =>
    elementLine(element, {
      mainUrl,
      hoistedFrames: allFrames,
      maxNameChars: STAGE1_NAME_CHARS,
      maxValueChars: STAGE1_VALUE_CHARS,
      maxDescriptionChars: STAGE1_DESCRIPTION_CHARS,
    }),
  );
  payload = build();
  if (payloadBytes(payload) <= MAX_DELIVERED_SNAPSHOT_BYTES) return payload;
  for (const limit of STAGE2_TEXT_LIMITS) {
    if (text.length > limit) {
      text = safeSlice(text, limit);
      truncated = true;
      payload = build();
      if (payloadBytes(payload) <= MAX_DELIVERED_SNAPSHOT_BYTES) return payload;
    }
  }
  while (elements.length > 0 && payloadBytes(payload) > MAX_DELIVERED_SNAPSHOT_BYTES) {
    elements.pop();
    truncated = true;
    payload = build();
  }
  if (payloadBytes(payload) <= MAX_DELIVERED_SNAPSHOT_BYTES) return payload;
  actions = [...actions];
  diagnostics = [...diagnostics];
  while ((actions.length > 0 || diagnostics.length > 0) && payloadBytes(payload) > MAX_DELIVERED_SNAPSHOT_BYTES) {
    if (actions.length > 0 && actions.length >= diagnostics.length) actions.shift();
    else diagnostics.shift();
    payload = build();
  }
  while (text.length > 0 && payloadBytes(payload) > MAX_DELIVERED_SNAPSHOT_BYTES) {
    const excess = payloadBytes(payload) - MAX_DELIVERED_SNAPSHOT_BYTES;
    text = safeSlice(text, Math.max(0, text.length - Math.max(1, excess)));
    truncated = true;
    payload = build();
  }
  while (siteMemories && siteMemories.length > 0 && payloadBytes(payload) > MAX_DELIVERED_SNAPSHOT_BYTES) {
    siteMemories.pop();
    truncated = true;
    payload = build();
  }
  return payload;
}

function elementKey(ref: string): string {
  return ref.slice(ref.indexOf(":") + 1);
}

function lineBody(line: string, ref: string): string {
  return line.slice(ref.length + 1);
}

function deliveredState(
  snapshot: BrowserSnapshot,
  reader: SnapshotReader,
  lines: readonly string[],
  deliveredText: string,
  deliveredTruncated: boolean,
  frames?: Readonly<Record<string, string>>,
  knownRefs?: ReadonlyMap<string, string>,
): DeliveredSnapshot {
  const elements = new Map<string, DeliveredElement>();
  const count = Math.min(snapshot.elements.length, lines.length);
  for (let index = 0; index < count; index++) {
    const element = snapshot.elements[index];
    const line = lines[index];
    if (!element || line === undefined) continue;
    const key = elementKey(element.ref);
    const body = lineBody(line, element.ref);
    elements.set(key, { ref: knownRefs?.get(key) ?? element.ref, body });
  }
  return {
    threadId: reader.threadId,
    turnId: reader.turnId,
    revision: snapshot.revision,
    url: snapshot.url,
    loading: snapshot.loading,
    truncated: deliveredTruncated,
    focus: snapshot.focus,
    elements,
    ...(frames ? { frames } : {}),
    text: deliveredText,
  };
}

function baseFor(
  snapshot: BrowserSnapshot,
  base: DeliveredSnapshot | undefined,
  reader: SnapshotReader,
  referenceFloor: number | null,
): DeliveredSnapshot | null {
  if (reader.full || !base || referenceFloor === null) return null;
  if (base.threadId !== reader.threadId || base.turnId !== reader.turnId) return null;
  if (base.revision < referenceFloor || base.revision >= snapshot.revision) return null;
  return base.url === snapshot.url ? base : null;
}

export function deliverSnapshot(
  snapshot: BrowserSnapshot,
  previous: DeliveredSnapshot | undefined,
  reader: SnapshotReader,
  referenceFloor: number | null,
  isCurrentReference: (ref: string) => boolean,
): { payload: DeliveredSnapshotPayload; delivered: DeliveredSnapshot } {
  const full = fullSnapshotPayload(snapshot);
  const base =
    snapshot.elementsNote === SNAPSHOT_ELEMENTS_INCOMPLETE_NOTE
      ? null
      : baseFor(snapshot, previous, reader, referenceFloor);
  if (!base)
    return {
      payload: full,
      delivered: deliveredState(snapshot, reader, full.elements, full.text, full.truncated === true, full.frames),
    };
  const added: string[] = [];
  const changed: string[] = [];
  const knownRefs = new Map<string, string>();
  const present = new Set(snapshot.elements.map((element) => elementKey(element.ref)));
  const count = Math.min(snapshot.elements.length, full.elements.length);
  for (let index = 0; index < count; index++) {
    const element = snapshot.elements[index];
    const line = full.elements[index];
    if (!element || line === undefined) continue;
    const key = elementKey(element.ref);
    const known = base.elements.get(key);
    const frameId =
      element.frame && full.frames && Object.hasOwn(full.frames, element.frame.id) ? element.frame.id : null;
    const baseFrameUrl =
      frameId !== null && base.frames && Object.hasOwn(base.frames, frameId) ? base.frames[frameId] : undefined;
    const frameChanged = frameId !== null && full.frames?.[frameId] !== baseFrameUrl;
    if (!known) added.push(line);
    else if (known.body !== lineBody(line, element.ref) || frameChanged || !isCurrentReference(known.ref))
      changed.push(line);
    else knownRefs.set(key, known.ref);
  }
  const removed = [...base.elements].filter(([key]) => !present.has(key)).map(([, element]) => element.ref);
  const diffFrames: Record<string, string> = {};
  if (full.frames) {
    for (const [id, url] of Object.entries(full.frames)) {
      const baseUrl = base.frames && Object.hasOwn(base.frames, id) ? base.frames[id] : undefined;
      if (baseUrl !== url) diffFrames[id] = url;
    }
  }
  const textChanges = full.text === base.text ? [] : textEdits(base.text, full.text);
  const fullText =
    textChanges === null || (textChanges.length > 0 && JSON.stringify(textChanges).length >= full.text.length);
  const {
    text: _text,
    loading,
    truncated,
    focus,
    diagnostics,
    actions,
    ...rest
  } = compactSnapshotBase(snapshot, {
    truncated: full.truncated === true,
    diagnostics: full.diagnostics ?? [],
    actions: full.actions ?? [],
    siteMemories: full.siteMemories ?? [],
  });
  const diff: SnapshotDiff = {
    since: base.revision,
    unchanged: knownRefs.size,
    ...(added.length > 0 ? { added } : {}),
    ...(changed.length > 0 ? { changed } : {}),
    ...(removed.length > 0 ? { removed } : {}),
    ...(!fullText && textChanges && textChanges.length > 0 ? { textChanges } : {}),
  };
  const focusChanged = JSON.stringify(focus) !== JSON.stringify(base.focus);
  const payload: DiffSnapshotPayload = {
    ...rest,
    ...(loading || base.loading ? { loading } : {}),
    ...(truncated || base.truncated ? { truncated } : {}),
    ...(focus !== null || focusChanged ? { focus } : {}),
    ...(diagnostics.length > 0 ? { diagnostics } : {}),
    ...(actions.length > 0 ? { actions } : {}),
    ...(Object.keys(diffFrames).length > 0 ? { frames: diffFrames } : {}),
    ...(fullText ? { text: full.text } : {}),
    diff,
  };
  if (payloadBytes(payload) >= payloadBytes(full))
    return {
      payload: full,
      delivered: deliveredState(snapshot, reader, full.elements, full.text, full.truncated === true, full.frames),
    };
  return {
    payload,
    delivered: deliveredState(
      snapshot,
      reader,
      full.elements,
      full.text,
      full.truncated === true,
      full.frames,
      knownRefs,
    ),
  };
}

type WordEdit = { kind: "same" | "removed" | "added"; word: string };

function textEdits(before: string, after: string): TextChange[] | null {
  const edits = wordEdits(before ? before.split(" ") : [], after ? after.split(" ") : [], MAX_TEXT_EDITS);
  if (!edits) return null;
  const changes: TextChange[] = [];
  let index = 0;
  while (index < edits.length) {
    if (edits[index]?.kind === "same") {
      index++;
      continue;
    }
    const context: string[] = [];
    for (let back = index - 1; back >= 0 && context.length < TEXT_CONTEXT_WORDS; back--) {
      const edit = edits[back];
      if (edit?.kind !== "same") break;
      context.unshift(edit.word);
    }
    const removed: string[] = [];
    const added: string[] = [];
    while (index < edits.length) {
      const edit = edits[index];
      if (!edit) break;
      if (edit.kind === "removed") removed.push(edit.word);
      else if (edit.kind === "added") added.push(edit.word);
      else {
        let run = 0;
        while (edits[index + run]?.kind === "same") run++;
        if (run >= TEXT_CONTEXT_WORDS || index + run >= edits.length) break;
        for (let offset = 0; offset < run; offset++) {
          const word = edits[index + offset]?.word ?? "";
          removed.push(word);
          added.push(word);
        }
        index += run;
        continue;
      }
      index++;
    }
    changes.push({
      before: context.join(" "),
      ...(removed.length > 0 ? { removed: removed.join(" ") } : {}),
      ...(added.length > 0 ? { added: added.join(" ") } : {}),
    });
  }
  return changes;
}

function wordEdits(before: readonly string[], after: readonly string[], limit: number): WordEdit[] | null {
  const max = Math.min(before.length + after.length, limit);
  const offset = max + 1;
  const frontier = new Int32Array(2 * max + 3);
  const trace: Int32Array[] = [];
  for (let distance = 0; distance <= max; distance++) {
    trace.push(frontier.slice());
    for (let diagonal = -distance; diagonal <= distance; diagonal += 2) {
      const down =
        diagonal === -distance ||
        (diagonal !== distance && (frontier[offset + diagonal - 1] ?? 0) < (frontier[offset + diagonal + 1] ?? 0));
      let x = down ? (frontier[offset + diagonal + 1] ?? 0) : (frontier[offset + diagonal - 1] ?? 0) + 1;
      let y = x - diagonal;
      while (x < before.length && y < after.length && before[x] === after[y]) {
        x++;
        y++;
      }
      frontier[offset + diagonal] = x;
      if (x >= before.length && y >= after.length) return editPath(trace, offset, before, after);
    }
  }
  return null;
}

function editPath(
  trace: readonly Int32Array[],
  offset: number,
  before: readonly string[],
  after: readonly string[],
): WordEdit[] {
  const edits: WordEdit[] = [];
  let x = before.length;
  let y = after.length;
  for (let distance = trace.length - 1; distance >= 0; distance--) {
    const frontier = trace[distance];
    if (!frontier) break;
    const diagonal = x - y;
    const down =
      diagonal === -distance ||
      (diagonal !== distance && (frontier[offset + diagonal - 1] ?? 0) < (frontier[offset + diagonal + 1] ?? 0));
    const previousDiagonal = down ? diagonal + 1 : diagonal - 1;
    const previousX = frontier[offset + previousDiagonal] ?? 0;
    const previousY = previousX - previousDiagonal;
    while (x > previousX && y > previousY) {
      x--;
      y--;
      edits.push({ kind: "same", word: before[x] ?? "" });
    }
    if (distance > 0) {
      if (x === previousX) edits.push({ kind: "added", word: after[previousY] ?? "" });
      else edits.push({ kind: "removed", word: before[previousX] ?? "" });
    }
    x = previousX;
    y = previousY;
  }
  return edits.reverse();
}
