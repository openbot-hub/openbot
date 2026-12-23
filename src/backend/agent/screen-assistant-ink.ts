import { SCREEN_INK_LIMIT } from "@openbot/contracts/ipc";
import { SCREEN_ASSISTANT_REPLY_LIMIT } from "@openbot/contracts/team-protocol/screen-assistant-v1";
import { redactSecrets } from "@openbot/logging";

type Redact = (text: string) => string;

const drawingFields = new Set([
  "mode",
  "title",
  "marks",
  "reply",
  "replyPosition",
  "memory",
  "summary",
  "size",
  "color",
]);
const MAX_DRAWING_DEPTH = 6;

function stringEnd(text: string, start: number) {
  for (let i = start + 1; i < text.length; i++) {
    if (text[i] === '"') return i;
    if (text[i] === "\\") i++;
  }
  return -1;
}

function drawingPrefix(text: string) {
  if (!text.startsWith("{")) return null;
  const scopes: (Set<string> | null)[] = [new Set()];
  let field = "";
  let end = 0;
  let count = 0;
  let expectMark = true;
  for (let i = 1; i < text.length; i++) {
    const token = text[i];
    if (token === " " || token === "\n" || token === "\r" || token === "\t") continue;
    const depth = scopes.length;
    if (depth === 2 && field === "marks") {
      if (token === "," && !expectMark) {
        expectMark = true;
        continue;
      }
      if (expectMark) {
        if ((token !== "[" && token !== "{") || count >= SCREEN_INK_LIMIT) return null;
      } else if (token !== "]") return null;
    }
    if (token === '"') {
      const last = stringEnd(text, i);
      if (last < 0) break;
      let next = last + 1;
      while (next < text.length && /\s/u.test(text.charAt(next))) next++;
      if (text[next] === ":") {
        const key = text.slice(i + 1, last);
        const keys = scopes.at(-1);
        if (!keys || key.includes("\\") || keys.has(key)) return null;
        keys.add(key);
        if (depth === 1) {
          if (!drawingFields.has(key)) return null;
          field = key;
        }
      }
      i = last;
    } else if (token === "[" || token === "{") {
      if (field === "replyPosition") {
        if (depth !== 1 || token !== "{") return null;
      } else if (depth === 1 && (field !== "marks" || token !== "[" || count)) return null;
      if (depth >= MAX_DRAWING_DEPTH) return null;
      scopes.push(token === "{" ? new Set() : null);
    } else if (token === "]" || token === "}") {
      if ((scopes.pop() === null) !== (token === "]")) return null;
      if (depth === 1) return i === text.length - 1 ? text : null;
      if (depth === 3) {
        end = i + 1;
        count++;
        expectMark = false;
      }
    }
  }
  return end ? `${text.slice(0, end)}]}` : null;
}

function editsPrefix(text: string) {
  if (!text.startsWith("{")) return null;
  const scopes = ["{"];
  let field = "";
  let list = "";
  let end = 0;
  for (let i = 1; i < text.length; i++) {
    const token = text[i];
    if (token === '"') {
      const last = stringEnd(text, i);
      if (last < 0) break;
      if (/^\s*:/u.test(text.slice(last + 1, last + 20))) {
        const key = text.slice(i + 1, last);
        if (scopes.length === 1) field = key;
        else if (scopes.length === 2) list = key;
      }
      i = last;
    } else if (token === "[" || token === "{") {
      scopes.push(token);
    } else if (token === "]" || token === "}") {
      if (scopes.pop() !== (token === "]" ? "[" : "{")) return null;
      if (field !== "edits" || list !== "items") continue;
      if (scopes.length === 3) end = i + 1;
      else if (scopes.length < 3) break;
    }
  }
  return end ? `${text.slice(0, end)}]}}` : null;
}

export function redactScreenAnswer(answer: string, redact: Redact): string {
  if (answer.length > SCREEN_ASSISTANT_REPLY_LIMIT) return "";
  let start = 0;
  let result = "";
  if (answer.includes("\\")) {
    for (let i = 0; i < answer.length; i++) {
      if (answer[i] !== '"') continue;
      const end = stringEnd(answer, i);
      if (end < 0) return "";
      const quoted = answer.slice(i, end + 1);
      if (quoted.includes("\\")) {
        let value: unknown;
        try {
          value = JSON.parse(quoted);
        } catch {
          return "";
        }
        if (typeof value !== "string") return "";
        const safe = redact(value);
        if (safe !== value) {
          result += answer.slice(start, i) + JSON.stringify(safe);
          if (result.length > SCREEN_ASSISTANT_REPLY_LIMIT) return "";
          start = end + 1;
        }
      }
      i = end;
    }
  }
  const safe = redact(result + answer.slice(start));
  return safe.length <= SCREEN_ASSISTANT_REPLY_LIMIT ? safe : "";
}

function inkCandidate(prefix: string) {
  if (prefix.length > SCREEN_ASSISTANT_REPLY_LIMIT) return "";
  const text = prefix.trim();
  const candidate = drawingPrefix(text) ?? editsPrefix(text);
  return candidate && candidate.length <= SCREEN_ASSISTANT_REPLY_LIMIT ? candidate : "";
}

function safeInk(candidate: string, redact: Redact) {
  return candidate && redactScreenAnswer(candidate, redact) === candidate ? candidate : "";
}

export function screenInkSnapshot(prefix: string, redact: Redact) {
  return safeInk(inkCandidate(prefix), redact);
}

export function screenInkObserver(snapshot: () => Redact, observe: (text: string, redact: Redact) => void) {
  let previous = "";
  return (prefix: string) => {
    const candidate = inkCandidate(prefix);
    if (candidate === previous) return;
    previous = candidate;
    const redact = candidate ? snapshot() : redactSecrets;
    observe(safeInk(candidate, redact), redact);
  };
}
