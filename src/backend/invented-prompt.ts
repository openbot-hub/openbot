export type InventedPromptMatch = "whole" | "partial" | "none";

export class InventedPromptFilter {
  #held = "";
  #line = "";
  #fence = "";
  #cut = false;

  constructor(private readonly match: (text: string) => InventedPromptMatch) {}

  get hiding(): boolean {
    return this.#cut || this.#held !== "";
  }

  push(text: string): string {
    if (this.#cut) return "";
    let rest = this.#held + text;
    let shown = "";
    this.#held = "";
    while (rest) {
      if (!this.#line && !this.#fence) {
        const match = this.match(rest);
        if (match === "whole") {
          this.#cut = true;
          return shown;
        }
        if (match === "partial") {
          this.#held = rest;
          return shown;
        }
      }
      const end = rest.indexOf("\n") + 1;
      const part = end ? rest.slice(0, end) : rest;
      this.#line += part;
      if (end) this.#endLine();
      shown += part;
      rest = rest.slice(part.length);
    }
    return shown;
  }

  end(): { rest: string; cut: boolean } {
    const cut = this.#cut || this.match(`${this.#held}\n`) === "whole";
    const rest = cut ? "" : this.#held;
    this.#held = "";
    this.#line = "";
    this.#fence = "";
    this.#cut = false;
    return { rest, cut };
  }

  #endLine(): void {
    const [, fence, info = ""] = /^ {0,3}(`{3,}|~{3,})([^\n]*)/u.exec(this.#line) ?? [];
    this.#line = "";
    if (!fence) return;
    if (!this.#fence) this.#fence = fence;
    else if (fence.startsWith(this.#fence) && !info.trim()) this.#fence = "";
  }
}

const REQUEST_TAG = "<USER_REQUEST>";
const SYSTEM_NOTE = "The following is a <SYSTEM_MESSAGE> not actually sent by the user.";
const ROLE_LINES = ["user", "user:", "ユーザー", "ユーザー:", "USER_REQUEST", "USER_REQUEST:"];
const REQUEST_LINES = [REQUEST_TAG, "USER_REQUEST", "USER_REQUEST:"];
const REQUEST_END = /\n<\/USER_REQUEST>\s*<ADDITIONAL_METADATA>/u;

export function matchAntigravityPrompt(text: string): InventedPromptMatch {
  const lineEnd = text.indexOf("\n");
  const line = (lineEnd < 0 ? text : text.slice(0, lineEnd)).trimEnd();
  if (lineEnd < 0)
    return text && [...ROLE_LINES, REQUEST_TAG].some((start) => start.startsWith(text) || start === line)
      ? "partial"
      : "none";
  const next = text.slice(lineEnd).trimStart();
  if (ROLE_LINES.includes(line)) {
    if (/^<USER_REQUEST>[ \t]*\r?\n/u.test(next) || next.startsWith(SYSTEM_NOTE)) return "whole";
    if ([REQUEST_TAG, SYSTEM_NOTE].some((start) => start.startsWith(next.trimEnd()))) return "partial";
  }
  if (!REQUEST_LINES.includes(line)) return "none";
  return REQUEST_END.test(text) ? "whole" : "partial";
}
