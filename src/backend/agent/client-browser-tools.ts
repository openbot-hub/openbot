import { createHash } from "node:crypto";
import { LOOPBACK_HOST } from "@openbot/contracts/browser-address";
import type { BrowserJsonValue } from "@openbot/contracts/ipc";
import { isString } from "@openbot/contracts/runtime-values";
import {
  CLIENT_BROWSER_FAILURE_CODES,
  type ClientBrowserAddedCommand,
  type ClientBrowserCommand,
  type ClientBrowserFailureCode,
  type ClientBrowserResult,
  type ClientBrowserTarget,
  type ClientTab,
} from "@openbot/contracts/team-protocol/client-browser-v1";
import { redactSecretsKeepingUnscanned, redactText } from "@openbot/logging";
import { Effect, Schema } from "effect";
import { type BrowserStepOutcome, runBrowserScript } from "../browser-script";
import {
  BROWSER_SCRIPT_DEFAULT_TIMEOUT_MS,
  BROWSER_SCRIPT_MAX_STEPS,
  type BrowserToolArguments,
  parseBrowserToolCall,
} from "../browser-tools";
import { boundedScriptValue, capHeadTailText, splitsSurrogatePair } from "../model-text-limit";
import { type DynamicToolResult, isRecord } from "../protocol";
import { rememberNewest } from "../remember-newest";

const TAB_PREFIX = "chrome:";
const OPENED_TABS_LIMIT = 200;
const LISTED_TAB_URL_MAX_CHARS = 200;
const LISTED_TAB_TITLE_MAX_CHARS = 120;
const CLIENT_TABS_MAX_BYTES = 12_000;
const CLIENT_TABS_MAX_COUNT = 30;

export class ClientBrowserFailed extends Schema.TaggedError<ClientBrowserFailed>()("ClientBrowserFailed", {
  code: Schema.Literals(CLIENT_BROWSER_FAILURE_CODES),
  message: Schema.String,
}) {}

export interface SharedChrome {
  chrome: string;
  tabs: ClientTab[];
  commands: readonly ClientBrowserAddedCommand[];
}

export interface ClientBrowser {
  tabs(memberId: string): SharedChrome[] | null;
  dropped(memberId: string): boolean;
  call(
    memberId: string,
    chrome: string,
    agent: { id: string; name: string },
    command: ClientBrowserCommand,
  ): Effect.Effect<ClientBrowserResult, ClientBrowserFailed>;
}

export class OpenedChromeTabs {
  readonly #tabs = new Set<string>();

  add(agentId: string, tabId: string): void {
    rememberNewest(this.#tabs, `${agentId}\n${tabId}`, OPENED_TABS_LIMIT);
  }

  has(agentId: string, tabId: string): boolean {
    return this.#tabs.has(`${agentId}\n${tabId}`);
  }

  forget(agentId: string, tabId: string): void {
    this.#tabs.delete(`${agentId}\n${tabId}`);
  }
}

export interface ChromeTurn {
  requesters: readonly string[];
  chrome: string | null;
  fromApp: boolean;
  answersOthers: boolean;
  selfStarted: boolean;
}

function memberKey(memberId: string): string {
  return createHash("sha256").update(memberId).digest("hex").slice(0, 8);
}

function sharedTab(memberId: string, chrome: string, tab: ClientTab): ClientTab {
  return { ...tab, id: `${TAB_PREFIX}${memberKey(memberId)}:${chrome}:${tab.id}` };
}

type ListedClientTab = ClientTab & { urlCut?: true };

function safeSlice(text: string, limit: number): string {
  if (limit <= 0) return "";
  if (limit >= text.length) return text;
  return text.slice(0, splitsSurrogatePair(text, limit) ? limit - 1 : limit);
}

function trimListedTabUrl(url: string): { url: string; cut: boolean } {
  if (url.length <= LISTED_TAB_URL_MAX_CHARS) return { url, cut: false };
  const queryStart = url.search(/[?#]/u);
  if (queryStart > 0 && queryStart <= LISTED_TAB_URL_MAX_CHARS - 2) {
    return { url: `${safeSlice(url, queryStart + 1)}…`, cut: true };
  }
  return { url: `${safeSlice(url, LISTED_TAB_URL_MAX_CHARS - 1)}…`, cut: true };
}

function trimListedTabTitle(title: string): string {
  const safe = redactSecretsKeepingUnscanned(title);
  return safe.length <= LISTED_TAB_TITLE_MAX_CHARS ? safe : `${safeSlice(safe, LISTED_TAB_TITLE_MAX_CHARS - 1)}…`;
}

function listedSharedTab(memberId: string, chrome: string, tab: ClientTab): ListedClientTab {
  const shared = sharedTab(memberId, chrome, tab);
  const title = trimListedTabTitle(shared.title);
  const safeUrl = redactSecretsKeepingUnscanned(shared.url);
  if (shared.active || safeUrl.length <= LISTED_TAB_URL_MAX_CHARS) return { ...shared, title, url: safeUrl };
  const trimmed = trimListedTabUrl(safeUrl);
  return { ...shared, title, url: trimmed.url, ...(trimmed.cut ? { urlCut: true as const } : {}) };
}

function boundedClientTabsPayload(tabs: readonly ListedClientTab[], note: string | null): string {
  const prioritized = [...tabs.filter((tab) => tab.active), ...tabs.filter((tab) => !tab.active)];
  const kept = prioritized.slice(0, CLIENT_TABS_MAX_COUNT);
  const build = (list: readonly ListedClientTab[]) => {
    const omittedTabs = tabs.length - list.length;
    return JSON.stringify({
      chromeTabs: list,
      ...(omittedTabs > 0 ? { omittedTabs } : {}),
      ...(note ? { note } : {}),
    });
  };
  let text = build(kept);
  while (kept.length > 1 && Buffer.byteLength(text, "utf8") > CLIENT_TABS_MAX_BYTES) {
    kept.pop();
    text = build(kept);
  }
  return text;
}

function chromesOf(browser: ClientBrowser | null, memberId: string, sender: string | null): SharedChrome[] {
  const chromes = browser?.tabs(memberId) ?? [];
  return [...chromes.filter(({ chrome }) => chrome === sender), ...chromes.filter(({ chrome }) => chrome !== sender)];
}

export function isClientBrowserCall(tool: string, args: unknown): boolean {
  if (!isRecord(args)) return false;
  return tool === "open" ? args.browser === "chrome" : isString(args.tabId) && args.tabId.startsWith(TAB_PREFIX);
}

export const OPEN_CHROME_PANEL =
  "open the OpenBot side panel in Chrome (click the Extensions icon, the puzzle piece, in the Chrome toolbar, then click OpenBot) and keep it open";

const NOTE =
  'chromeTabs are the open tabs of the person\'s own Chrome; the first is the tab that the person looks at now. They take snapshot, screenshot, navigate, click, type, select_option, press, scroll, wait_for, run_script and close_tab; open with browser: "chrome" opens one there. open, navigate and wait_for return a snapshot; use run_script for a known sequence of steps. The person approves each new site; a denied action is final.';

const APP_NOTE = `The person's own Chrome is connected through the OpenBot extension. Use it only when the person asks for their own Chrome; else use the OpenBot browser. open with browser: "chrome" opens a new tab there, with the person's sign-ins. chromeTabs are only the tabs that you opened there. The person approves each new site on a card in the OpenBot side panel only, so tell them to ${OPEN_CHROME_PANEL}. When a click opens another tab, you cannot see it: call open with the address of the link. You cannot use a tab that the person opened: for that, ask the person to send the request from the OpenBot side panel in Chrome.`;

const SELF_STARTED_NOTE =
  'This turn started by itself after your background work, so here you can use only the Chrome tabs that you opened. To continue on a page that the person opened, call open with browser: "chrome" and the address of that page.';

export function withOpenedTabs(
  result: DynamicToolResult,
  browser: ClientBrowser | null,
  memberId: string,
  agentId: string,
  opened: OpenedChromeTabs,
  selfStarted = false,
  shouldIncludeNote: (note: string) => boolean = () => true,
): DynamicToolResult {
  const chromes = browser?.tabs(memberId);
  if (!chromes) return result;
  const chromeTabs = chromes
    .flatMap(({ chrome, tabs }) => tabs.map((tab) => listedSharedTab(memberId, chrome, tab)))
    .filter((tab) => opened.has(agentId, tab.id));
  const note = selfStarted ? `${SELF_STARTED_NOTE} ${APP_NOTE}` : APP_NOTE;
  const text = boundedClientTabsPayload(chromeTabs, shouldIncludeNote(note) ? note : null);
  return { ...result, contentItems: [...result.contentItems, { type: "inputText", text }] };
}

export function withClientTabs(
  result: DynamicToolResult,
  browser: ClientBrowser | null,
  requesters: readonly string[],
  sender: string | null = null,
  shouldIncludeNote: (note: string) => boolean = () => true,
): DynamicToolResult {
  const shared = onlyRequester(requesters).flatMap((memberId) =>
    chromesOf(browser, memberId, sender).map(({ chrome, tabs }) =>
      tabs.map((tab) => listedSharedTab(memberId, chrome, tab)),
    ),
  );
  if (shared.length) {
    const text = boundedClientTabsPayload(shared.flat(), shouldIncludeNote(NOTE) ? NOTE : null);
    return { ...result, contentItems: [...result.contentItems, { type: "inputText", text }] };
  }
  const refusal = requesters.length ? notSharedText(browser, requesters) : null;
  if (!refusal) return result;
  const text = JSON.stringify({ chromeTabs: [], note: refusal });
  return { ...result, contentItems: [...result.contentItems, { type: "inputText", text }] };
}

const TOOLS =
  "snapshot, screenshot, navigate, click, type, select_option, press, scroll, wait_for, run_script and close_tab";
const UNSUPPORTED = `On a Chrome tab, use only ${TOOLS}.`;
const PERSON_CHOOSES_OPTION =
  "The OpenBot extension in this Chrome is an older version that cannot choose an option of a dropdown. Do not type into the dropdown. Ask the person to choose the option in that tab, then go on.";
const PERSON_TYPES_SECRETS =
  "On a Chrome tab, the person types passwords and other secrets. Ask the person to type it in that tab, then go on.";
const NOT_SHARED =
  "No Chrome tabs are shared in this turn. Use the OpenBot browser: call open without browser. Do not ask the person to install or set up anything for Chrome.";
const SELF_STARTED =
  "The person's Chrome is not available in this turn, because the turn started by itself and OpenBot cannot connect it to a request of one person in this chat. If the work needs their Chrome, end your turn and ask the person to send a message to continue. For other web work, use the OpenBot browser: call open without browser. Do not ask the person to install or set up anything for Chrome.";
const SHARING_STOPPED =
  'The person sent this message from their own Chrome, but its tabs are not shared now: "Share browser tabs" is off in the OpenBot extension, or the extension lost its connection to OpenBot. Do not try Chrome again in this turn, and do not move the work to the OpenBot browser without asking. Tell the person to open the OpenBot side panel in Chrome, check that "Share browser tabs" is on in its settings, and send the message again.';
const MANY_REQUESTERS =
  "Chrome tabs are not available in this turn, because it answers messages from more than one person. Use the OpenBot browser: call open without browser. To use their own Chrome, a person sends the request alone from the OpenBot side panel in Chrome.";
export const CHROME_DROPPED =
  "The connection to the person's Chrome dropped for a moment, so this action may not have run. Wait a few seconds, then check the page and try again if needed. If it fails again, tell the person.";
const APP_SHARING_STOPPED =
  'The person\'s Chrome is not connected now: "Share browser tabs" is off in the OpenBot extension, or the extension lost its connection to OpenBot. Tell the person, and do not move the work to the OpenBot browser without asking.';
const ANSWERS_OTHERS =
  "The person's Chrome is not available in this turn, because the turn also handles other work, and its answer can go to a routine, another person or a chat app. Do not move the request to the OpenBot browser without asking. Finish that work, and ask the person to send the request again after it.";
const APP_OPEN_DROPPED = `${CHROME_DROPPED} The new tab can be open in Chrome, but you cannot see it from this chat, so ask the person to look before you open the address again.`;
const NOT_OPENED_HERE =
  'From this chat, you can use only the Chrome tabs that you opened, and this is not one of them now. For a page, call open with browser: "chrome" again. To use a tab that the person opened, ask the person to send the request from the OpenBot side panel in Chrome.';

function onlyRequester(requesters: readonly string[]): readonly string[] {
  return requesters.length === 1 ? requesters : [];
}

function notSharedText(browser: ClientBrowser | null, requesters: readonly string[]): string {
  const [requester] = onlyRequester(requesters);
  if (requester === undefined) return requesters.length ? MANY_REQUESTERS : NOT_SHARED;
  if (browser?.tabs(requester)) return FAILURES["not-found"];
  return browser?.dropped(requester) ? CHROME_DROPPED : SHARING_STOPPED;
}

export function answersOthersRefusal(browser: ClientBrowser | null, requesters: readonly string[]): DynamicToolResult {
  return failure(requesters.some((id) => browser?.tabs(id)) ? ANSWERS_OTHERS : NOT_SHARED);
}

function appRefusal(
  browser: ClientBrowser | null,
  requesters: readonly string[],
  openedTab: string | null,
  sharedBefore: boolean,
): string {
  const [requester] = onlyRequester(requesters);
  if (requester === undefined) return requesters.some((id) => browser?.tabs(id)) ? MANY_REQUESTERS : NOT_SHARED;
  if (browser?.tabs(requester)) return FAILURES["not-found"];
  if (browser?.dropped(requester)) return CHROME_DROPPED;
  const worksInChrome = sharedBefore || openedTab?.startsWith(`${TAB_PREFIX}${memberKey(requester)}:`);
  return worksInChrome ? APP_SHARING_STOPPED : NOT_SHARED;
}

function chromeFailureText(
  browser: ClientBrowser,
  memberId: string,
  chrome: string,
  fromApp: boolean,
  opens: boolean,
  error: ClientBrowserFailed,
) {
  if (fromApp && opens && error.message === CHROME_DROPPED) return APP_OPEN_DROPPED;
  if (error.code !== "not-shared") return failureText(error);
  const otherChrome = browser.tabs(memberId)?.some((shared) => shared.chrome !== chrome);
  if (otherChrome) return FAILURES["not-found"];
  return fromApp ? APP_SHARING_STOPPED : SHARING_STOPPED;
}

const FAILURES: Record<ClientBrowserFailureCode, string> = {
  denied: "The person denied this action in Chrome. Do not try it again in another way; tell the person.",
  "not-shared": SHARING_STOPPED,
  "not-found": "The tab is not shared now. Call list_tabs.",
  timeout:
    "The OpenBot extension in Chrome sent no answer in time. Call list_tabs and try once more; if it fails again, tell the person.",
  failed: "Chrome could not do the action.",
};

const EXTENSION_LATE = "The command took too long, and the agent was told that it did not run.";

const APPROVAL_UNANSWERED = "The person did not answer in time. Ask the person in the chat first.";
const APPROVAL_NOT_SEEN = `The person did not answer the approval card, and the card closed, so there is nothing to approve now. The card shows only in the OpenBot side panel in Chrome, and the person may not have seen it. Do not try again in this turn. Ask the person to ${OPEN_CHROME_PANEL}, and to tell you when it is open. Then try again.`;

const BROWSER_PAGE_REFUSALS = ["The extensions gallery cannot be scripted.", "Cannot access a chrome:// URL"];
const BROWSER_REFUSES_PAGE =
  "The browser does not let extensions read or use this page, so OpenBot cannot use this tab. Do not try again on this tab. Tell the person that their browser blocks extensions on this page. When the task does not need the person's sign-in in that browser, open the page in the OpenBot browser: call open without browser.";

const NO_SERVER_ANSWER_PAGE =
  /^Title: [^\n]*\nURL: chrome-error:\/\/[\s\S]*\bERR_(?:CONNECTION_(?:REFUSED|RESET|CLOSED|FAILED|TIMED_OUT)|ADDRESS_UNREACHABLE|EMPTY_RESPONSE|TIMED_OUT)\b/u;
export const LOCAL_PAGE_NOT_OPENED = "This local page did not open in the person's Chrome.";
const LOCAL_PAGE_FAILED = `${LOCAL_PAGE_NOT_OPENED} Only the person can choose the OpenBot browser instead, so end your answer with this question, in their language, and wait: "Should I open it in the OpenBot browser instead?" First check on your computer that the local server answers. If it does not, start it again and try once more. If it does, do not try again in this Chrome. localhost, 127.0.0.1 and ::1 always mean the computer that this Chrome runs on, and that can be a different computer than yours. So this Chrome is on another computer, or the local server does not answer. Before the question, tell the person in plain words that the page did not open and that these are the possible causes, and do not say that one is certain. The OpenBot browser runs on your computer: when the person agrees, or already agreed in the request, call open without browser.`;

function refusesPage(error: ClientBrowserFailed): boolean {
  return error.code === "failed" && BROWSER_PAGE_REFUSALS.some((refusal) => error.message.endsWith(refusal));
}

function failureText(error: ClientBrowserFailed): string {
  if (refusesPage(error)) return BROWSER_REFUSES_PAGE;
  if (!error.message) return FAILURES[error.code];
  if (error.message === APPROVAL_UNANSWERED) return APPROVAL_NOT_SEEN;
  if (error.code === "failed") return `${FAILURES.failed} ${redactText(error.message)}`;
  return error.code === "timeout" && error.message !== EXTENSION_LATE ? error.message : FAILURES[error.code];
}

function failure(text: string): DynamicToolResult {
  return { success: false, contentItems: [{ type: "inputText", text }] };
}

type Target = BrowserToolArguments<"click">["target"];

function clientTarget(target: Target): ClientBrowserTarget | string {
  if (target.kind === "ref") return { ref: target.ref };
  if (target.kind === "point") return { x: target.x, y: target.y };
  if (target.kind === "role") return "On a Chrome tab, use a ref, text, css or point target.";
  if (target.nth !== undefined) return "On a Chrome tab, a target has no nth: use a ref or a more exact selector.";
  return target.kind === "css" ? { css: target.selector } : { text: target.text };
}

function clientCommand(
  tool: string,
  args: unknown,
  tabId: string,
  runsSelect: () => boolean,
): ClientBrowserCommand | string {
  if (tool === "submit_secret" || tool === "request_takeover") return PERSON_TYPES_SECRETS;
  let call: ReturnType<typeof parseBrowserToolCall>;
  try {
    call = parseBrowserToolCall(tool, args);
  } catch (error) {
    return error instanceof Error ? error.message : UNSUPPORTED;
  }
  switch (call.tool) {
    case "open":
      return { kind: "open", url: call.args.url };
    case "snapshot":
    case "close_tab":
      return { kind: call.tool, tabId };
    case "screenshot":
      return call.args.ref === undefined ? { kind: "screenshot", tabId } : "On a Chrome tab, screenshot takes no ref.";
    case "navigate":
      if (call.args.url !== undefined) return { kind: "navigate", tabId, url: call.args.url };
      if (call.args.direction !== undefined) return { kind: "navigate", tabId, direction: call.args.direction };
      return "navigate needs url or direction.";
    case "click": {
      const { button, clickCount, modifiers } = call.args;
      if ((button ?? "left") !== "left" || (clickCount ?? 1) !== 1 || modifiers)
        return "On a Chrome tab, click is one left click.";
      const target = clientTarget(call.args.target);
      return isString(target) ? target : { kind: "click", tabId, target };
    }
    case "type": {
      if (!call.args.target) return "On a Chrome tab, type needs a target.";
      if ((call.args.mode ?? "replace") !== "replace") return "On a Chrome tab, type replaces the text.";
      const target = clientTarget(call.args.target);
      if (isString(target)) return target;
      return { kind: "type", tabId, target, text: call.args.text, submit: call.args.submit ?? false };
    }
    case "select_option": {
      if (!runsSelect()) return PERSON_CHOOSES_OPTION;
      const target = clientTarget(call.args.target);
      return isString(target) ? target : { kind: "select", tabId, target, values: call.args.values };
    }
    case "press":
      return call.args.target
        ? "On a Chrome tab, press takes no target."
        : { kind: "press", tabId, key: call.args.key };
    case "scroll":
      return call.args.target
        ? "On a Chrome tab, scroll takes no target."
        : { kind: "scroll", tabId, deltaX: call.args.deltaX ?? 0, deltaY: call.args.deltaY ?? 0 };
    case "wait_for": {
      const { target, url, state, text, timeoutMs } = call.args;
      if (target || url || state) return "On a Chrome tab, wait_for takes text or timeoutMs only.";
      if (text !== undefined) return { kind: "wait_for", tabId, text };
      return timeoutMs === undefined ? "wait_for needs text or timeoutMs." : { kind: "wait_for", tabId, ms: timeoutMs };
    }
    default:
      return UNSUPPORTED;
  }
}

function stripDuplicateTabHeader(text: string, tab: ClientTab | null): string {
  if (!tab) return text;
  const prefix = `Title: ${tab.title}\nURL: ${tab.url}`;
  if (text === prefix) return "";
  if (text.startsWith(`${prefix}\n`)) return text.slice(prefix.length + 1);
  return text;
}

function toolResult(
  memberId: string,
  chrome: string,
  result: ClientBrowserResult,
  includeTab = true,
): DynamicToolResult["contentItems"] {
  const stripped = result.text ? stripDuplicateTabHeader(result.text, result.tab) : "";
  const text = stripped ? capHeadTailText(redactSecretsKeepingUnscanned(stripped), CLIENT_RESULT_TEXT_MAX_CHARS) : "";
  return [
    ...(includeTab && result.tab
      ? [{ type: "inputText" as const, text: JSON.stringify({ tab: sharedTab(memberId, chrome, result.tab) }) }]
      : []),
    ...(text ? [{ type: "inputText" as const, text }] : []),
    ...(result.image ? [{ type: "inputImage" as const, imageUrl: `data:image/jpeg;base64,${result.image}` }] : []),
  ];
}

const CLIENT_RESULT_TEXT_MAX_CHARS = 32_000;
const CLIENT_SCRIPT_READ_VALUE_MAX_CHARS = 32_000;

function redactScriptValue(value: BrowserJsonValue | undefined): BrowserJsonValue | undefined {
  if (value === undefined || value === null || typeof value === "boolean" || typeof value === "number") return value;
  if (typeof value === "string") return redactSecretsKeepingUnscanned(value);
  if (Array.isArray(value)) return value.map((item) => redactScriptValue(item) ?? null);
  return Object.fromEntries(Object.entries(value).map(([key, item]) => [key, redactScriptValue(item) ?? null]));
}

function boundedClientScriptValue(
  value: BrowserJsonValue | undefined,
  valueIsRead: boolean,
): { value?: BrowserJsonValue; valueCut?: string } {
  const redacted = redactScriptValue(value);
  if (redacted === undefined) return {};
  if (valueIsRead && typeof redacted === "string") {
    if (redacted.length <= CLIENT_SCRIPT_READ_VALUE_MAX_CHARS) return { value: redacted };
    return {
      value: capHeadTailText(redacted, CLIENT_SCRIPT_READ_VALUE_MAX_CHARS),
      valueCut: `[OpenBot cut this snapshot result from ${redacted.length} characters. Filter or extract only the needed fields inside run_script.]`,
    };
  }
  return { value: redacted, ...boundedScriptValue(redacted) };
}

function localPageFailure(
  rawText: string,
  addresses: readonly (string | undefined)[],
): DynamicToolResult["contentItems"] {
  const failed = NO_SERVER_ANSWER_PAGE.test(rawText);
  const known = addresses.filter((address) => address !== undefined);
  const local = known.every((address) => LOOPBACK_HOST.test(URL.parse(address)?.hostname ?? ""));
  return failed && known.length && local ? [{ type: "inputText", text: LOCAL_PAGE_FAILED }] : [];
}

const READS_PAGE = new Set(["open", "navigate", "wait_for"]);
const ACTS_ON_PAGE = new Set(["click", "type", "select_option", "press", "scroll"]);
const SCRIPT_UNSUPPORTED =
  "On a Chrome tab, a script can use navigate, click, type, selectOption, press, scroll, waitFor with text or a time, sleep and snapshot.";

type ChromeCall = (command: ClientBrowserCommand) => Effect.Effect<ClientBrowserResult, ClientBrowserFailed>;

type ExplainFailure = (error: ClientBrowserFailed) => string;

function readAfter(
  call: ChromeCall,
  tabId: string,
  memberId: string,
  chrome: string,
  explain: ExplainFailure,
  includeTab = true,
) {
  return call({ kind: "snapshot", tabId }).pipe(
    Effect.map((result) => ({
      items: toolResult(memberId, chrome, result, includeTab),
      rawText: result.text ?? "",
      tab: result.tab,
    })),
    Effect.catchTag("ClientBrowserFailed", (error) =>
      Effect.succeed({
        items: [{ type: "inputText" as const, text: JSON.stringify({ snapshotError: explain(error) }) }],
        rawText: "",
        tab: null,
      }),
    ),
  );
}

function stepOutcome(error: ClientBrowserFailed, explain: ExplainFailure): BrowserStepOutcome {
  if (error.code === "not-found") return { status: "tab_closed" };
  return {
    status: "error",
    error: explain(error),
    ...(error.code === "timeout" ? { dispatched: true } : {}),
  };
}

const runChromeScript = Effect.fn("runChromeScript")(function* (
  call: ChromeCall,
  explain: ExplainFailure,
  runsSelect: () => boolean,
  args: BrowserToolArguments<"run_script">,
  tabId: string,
  memberId: string,
  chrome: string,
  firstTab: ClientTab | undefined,
) {
  let url = firstTab?.url;
  let title = firstTab?.title;
  let didMutate = false;
  const latest: { read: ClientBrowserResult | null } = { read: null };
  const run = yield* runBrowserScript({
    script: args.script,
    timeoutMs: args.timeoutMs ?? BROWSER_SCRIPT_DEFAULT_TIMEOUT_MS,
    maxSteps: BROWSER_SCRIPT_MAX_STEPS,
    currentUrl: () => url,
    stepsRunToEnd: true,
    onSleep: () => {
      didMutate = true;
      latest.read = null;
    },
    runStep: (step) => {
      const { action, ...fields } = step;
      if (action !== "snapshot") didMutate = true;
      const command = clientCommand(action, { ...fields, tabId: args.tabId }, tabId, runsSelect);
      if (isString(command))
        return Effect.succeed<BrowserStepOutcome>({
          status: "error",
          error: command === UNSUPPORTED ? SCRIPT_UNSUPPORTED : command,
        });
      latest.read = null;
      return call(command).pipe(
        Effect.map((result): BrowserStepOutcome => {
          if (result.tab) {
            url = result.tab.url;
            title = result.tab.title;
          }
          if (action === "snapshot") latest.read = result;
          return action === "snapshot" ? { status: "ok", value: result.text } : { status: "ok" };
        }),
        Effect.catchTag("ClientBrowserFailed", (error) => Effect.succeed(stepOutcome(error, explain))),
      );
    },
  });
  const valueIsRead = latest.read !== null && run.value === latest.read.text;
  const boundedValue = boundedClientScriptValue(run.value, valueIsRead);
  const ended = run.status === "tab_closed" || run.status === "user_control" || run.status === "dialog";
  const skipLatestRead =
    args.finalSnapshot === undefined &&
    run.status === "completed" &&
    !didMutate &&
    run.value !== undefined &&
    !valueIsRead &&
    boundedValue.valueCut === undefined;
  const after =
    args.finalSnapshot === false || ended || latest.read
      ? null
      : yield* readAfter(call, tabId, memberId, chrome, explain, false);
  if (after?.tab) {
    url = after.tab.url;
    title = after.tab.title;
  }
  const final =
    args.finalSnapshot === false || ended
      ? []
      : latest.read
        ? skipLatestRead
          ? []
          : toolResult(memberId, chrome, valueIsRead ? { ...latest.read, text: "" } : latest.read, false)
        : (after?.items ?? []);
  const shownRawText = latest.read ? (latest.read.text ?? "") : (after?.rawText ?? "");
  const localFailure = localPageFailure(shownRawText, [url]);
  const summary = {
    tabId: args.tabId,
    pageRead: shownRawText.startsWith("Title: "),
    ...(url === undefined ? {} : { url }),
    ...(title === undefined ? {} : { title: redactSecretsKeepingUnscanned(title) }),
    status: run.status,
    steps: run.steps,
    ...boundedValue,
    ...(run.error === undefined ? {} : { error: redactText(run.error) }),
    ...(run.writeStatus === undefined ? {} : { writeStatus: run.writeStatus }),
    ...(run.possibleCommit === undefined ? {} : { possibleCommit: run.possibleCommit }),
    ...(run.retry === undefined ? {} : { retry: run.retry }),
    ...(run.commits === undefined ? {} : { commits: run.commits }),
    ...(run.log ? { log: run.log } : {}),
  };
  const items: DynamicToolResult["contentItems"] = [
    ...localFailure,
    { type: "inputText", text: JSON.stringify(summary) },
    ...final,
  ];
  return { success: run.status === "completed" && !localFailure.length, contentItems: items };
});

const WAIT_LINE_DELAY_MS = 3_000;

export const runClientBrowserTool = Effect.fn("runClientBrowserTool")(function* (
  browser: ClientBrowser | null,
  requesters: readonly string[],
  agent: { id: string; name: string },
  tool: string,
  args: unknown,
  opened = new OpenedChromeTabs(),
  fromApp = false,
  sender: string | null = null,
  selfStarted = false,
  showWaitLine: () => () => void = () => () => undefined,
) {
  const calledTab = tool !== "open" && isRecord(args) && isString(args.tabId) ? args.tabId : null;
  const openedHere = calledTab !== null && opened.has(agent.id, calledTab);
  const sharing = onlyRequester(requesters).filter((memberId) => browser?.tabs(memberId));
  let memberId: string | undefined;
  let chrome = "";
  let tabId = "";
  if (tool === "open") {
    memberId = sharing[0];
    chrome = (memberId && chromesOf(browser, memberId, sender)[0]?.chrome) || "";
  } else if (isRecord(args) && isString(args.tabId)) {
    const [key, chromeKey = "", ...rest] = args.tabId.slice(TAB_PREFIX.length).split(":");
    memberId = sharing.find((id) => memberKey(id) === key);
    chrome = chromeKey;
    tabId = rest.join(":");
  }
  if (fromApp && calledTab !== null && !openedHere && sharing.length) return failure(NOT_OPENED_HERE);
  if (selfStarted && !requesters.length) return failure(SELF_STARTED);
  if (!browser || !memberId)
    return failure(
      fromApp
        ? appRefusal(browser, requesters, openedHere ? calledTab : null, selfStarted && sender !== null)
        : notSharedText(browser, requesters),
    );
  const member = memberId;
  const call: ChromeCall = (next) => {
    let endWaitLine = () => {};
    const waitLine =
      fromApp && next.kind !== "wait_for"
        ? Effect.sync(() => {
            endWaitLine = showWaitLine();
          }).pipe(Effect.delay(WAIT_LINE_DELAY_MS), Effect.andThen(Effect.never))
        : Effect.never;
    return browser.call(member, chrome, agent, next).pipe(
      Effect.raceFirst(waitLine),
      Effect.ensuring(Effect.sync(() => endWaitLine())),
      Effect.tap((result) =>
        Effect.sync(() => {
          if (next.kind === "open" && result.tab) opened.add(agent.id, sharedTab(member, chrome, result.tab).id);
          if (calledTab === null || !openedHere) return;
          if (next.kind === "close_tab") opened.forget(agent.id, calledTab);
          else opened.add(agent.id, calledTab);
        }),
      ),
      Effect.tapError((error) =>
        Effect.sync(() => {
          const connected = browser.tabs(member)?.some((shared) => shared.chrome === chrome);
          if (error.code === "not-found" && connected && calledTab !== null) opened.forget(agent.id, calledTab);
        }),
      ),
    );
  };
  const explain: ExplainFailure = (error) =>
    chromeFailureText(browser, member, chrome, fromApp, tool === "open", error);
  const runsSelect = () => {
    const shared = browser.tabs(member)?.find((entry) => entry.chrome === chrome);
    return !shared || shared.commands.includes("select");
  };
  if (tool === "run_script") {
    let parsed: ReturnType<typeof parseBrowserToolCall>;
    try {
      parsed = parseBrowserToolCall("run_script", args);
    } catch (error) {
      return failure(error instanceof Error ? error.message : UNSUPPORTED);
    }
    if (parsed.tool !== "run_script") return failure(UNSUPPORTED);
    const script = parsed.args;
    const firstTab = browser
      .tabs(member)
      ?.find((shared) => shared.chrome === chrome)
      ?.tabs.find((tab) => tab.id === tabId);
    return yield* runChromeScript(call, explain, runsSelect, script, tabId, member, chrome, firstTab);
  }
  const command = clientCommand(tool, args, tabId, runsSelect);
  if (isString(command)) return failure(command);
  const reads =
    (READS_PAGE.has(tool) && !(command.kind === "wait_for" && "ms" in command)) ||
    (isRecord(args) && args.snapshot === true && ACTS_ON_PAGE.has(tool));
  return yield* call(command).pipe(
    Effect.flatMap((result) => {
      const items = toolResult(member, chrome, result);
      const readTab = command.kind === "open" ? result.tab?.id : tabId;
      if (!reads || !readTab) return Effect.succeed({ items, localFailure: [] });
      const addresses = ["url" in command ? command.url : undefined, result.tab?.url];
      return readAfter(call, readTab, member, chrome, explain).pipe(
        Effect.map((more) => ({
          items: [...items, ...more.items],
          localFailure: localPageFailure(more.rawText, addresses),
        })),
      );
    }),
    Effect.map(
      ({ items, localFailure }): DynamicToolResult => ({
        success: !localFailure.length,
        contentItems: items.length ? [...localFailure, ...items] : [{ type: "inputText", text: "Done." }],
      }),
    ),
    Effect.catchTag("ClientBrowserFailed", (error) => Effect.succeed(failure(explain(error)))),
  );
});
