import assert from "node:assert/strict";
import { EventEmitter } from "node:events";
import { SCREEN_INK_LIMIT, type ScreenInkMark } from "@openbot/contracts/ipc";
import { MASKED_VALUE } from "@openbot/contracts/masked-text";
import {
  SCREEN_ASSISTANT_REPLY_LIMIT,
  type ScreenReplyPreview,
  screenAssistantEditsText,
  screenAssistantInkEvent,
} from "@openbot/contracts/team-protocol/screen-assistant-v1";
import { redactSecrets } from "@openbot/logging";
import { Effect } from "effect";
import { toollessTurn } from "../src/backend/agent/profile-generation";
import { redactScreenAnswer, screenInkObserver, screenInkSnapshot } from "../src/backend/agent/screen-assistant-ink";
import type { AgentClient, DiagnosticOrigin } from "../src/backend/agent-client";
import { redactMcpValues } from "../src/backend/mcp-redaction";
import type { AppServerNotification, AppServerRequest, ResponseDecoder } from "../src/backend/protocol";
import { observeInk } from "../src/main/screen-assistant-ink-stream";
import { type AssistantPlan, assistantPlan } from "../src/main/screen-assistant-plan";
import { writeReport } from "./channel-e2e-support";

const size = { width: 1600, height: 900 };
function streamedInkMarks(prefix: string, canvas: typeof size) {
  const shown: ScreenInkMark[][] = [];
  screenInkObserver(
    () => redactSecrets,
    observeInk({
      size: canvas,
      show: (marks) => shown.push(marks),
    }),
  )(prefix);
  return shown.at(-1) ?? null;
}
const label = 'A "quoted" label with ]}, [ and \\ 路線';
const points = [
  [360, 90],
  [420, 270],
  [560, 180],
];
const compact = [
  ["a", "box", 80, 90, 400, 270, label],
  ["b", "path", 320, 180, 640, 90, { points, stroke: 3 }],
  ["c", "check", 720, 90, 880, 270, { checked: true, text: "Ready" }],
];
const named = [
  { kind: "box", id: "a", x: 80, y: 90, x2: 400, y2: 270, text: label },
  { kind: "path", id: "b", x: 320, y: 180, x2: 640, y2: 90, points, stroke: 3 },
  { kind: "check", id: "c", x: 720, y: 90, x2: 880, y2: 270, text: "Ready", checked: true },
];
const checks: string[] = [];
const streams: { format: string; snapshots: number; replyBytes: number; markBytes: number[] }[] = [];

class DrawingReplay
  extends EventEmitter<{
    notification: [notification: AppServerNotification];
    request: [request: AppServerRequest];
    exit: [error: Error];
    diagnostic: [message: string, origin?: DiagnosticOrigin];
  }>
  implements AgentClient
{
  readonly provider = "codex";
  readonly running = true;
  readonly start = () => assert.fail("Unexpected client start.");
  readonly stop = () => Effect.void;
  readonly notify = () => assert.fail("Unexpected notification.");
  readonly respond = () => assert.fail("Unexpected response.");
  readonly respondError = () => assert.fail("Unexpected error response.");

  constructor(
    private readonly chunks: readonly string[],
    private readonly answer: string,
  ) {
    super();
  }

  request<T>(method: string, _params: unknown, decode: ResponseDecoder<T>) {
    return Effect.sync(() => {
      if (method === "config/read") return decode({});
      if (method === "thread/start") return decode({ thread: { id: "ink" } });
      assert.equal(method, "turn/start");
      const send = (method: string, params: unknown) => this.emit("notification", { method, params });
      const item = { id: "thought", type: "agentMessage", phase: "commentary" };
      send("item/started", { item });
      send("item/agentMessage/delta", { itemId: item.id, delta: '{"mode":"done","marks":[["x","box",1,1,2,2]]}' });
      send("item/completed", { item });
      for (const delta of this.chunks) send("item/agentMessage/delta", { itemId: "reply", delta });
      send("item/completed", { item: { id: "reply", type: "agentMessage", text: this.answer } });
      send("turn/completed", { turn: { status: "completed" } });
      return decode({});
    });
  }
}

async function replayTurn(chunks: string[], answer = chunks.join(""), hidden: string[] = []) {
  const changes: string[][] = [];
  const replies: (ScreenReplyPreview | null)[] = [];
  let reads = 0;
  const preview = screenInkObserver(
    () => {
      reads++;
      const values = [...hidden];
      return (text) => redactMcpValues(text, values, redactSecrets);
    },
    observeInk({
      size,
      show: (marks) => changes.push(marks.map((mark) => mark.id)),
      reply: (value) => replies.push(value),
    }),
  );
  const turn = await Effect.runPromise(
    toollessTurn(
      new DrawingReplay(chunks, answer),
      ".",
      {
        provider: "codex",
        id: "replay",
        name: "Replay",
        description: "",
        defaultReasoningEffort: "low",
        supportedReasoningEfforts: ["low"],
      },
      "Draw the example.",
      Effect.void,
      (_event, prefix) => {
        if (prefix !== undefined) preview(prefix);
      },
      "screen",
    ),
  );
  assert.equal(turn.text, answer);
  return { changes, reads, ...(replies.length ? { replies } : {}) };
}

function replay(format: string, header: string, rows: string[], chunkSize: number) {
  let text = header;
  const markBytes = rows.map((row, i) => {
    text += (i ? ",\n " : "") + row;
    return Buffer.byteLength(text);
  });
  text += '\n ], "summary": "Three marks."}';
  const final = assistantPlan(text, size);
  assert.ok(final?.marks && !final.actions && !final.edits);
  assert.equal(final.marks.length, rows.length);
  assert.equal(final.marks[0]?.x, 50);
  assert.equal(final.marks[0]?.y, 100);
  assert.equal(final.marks[0]?.text, label);
  const encoded = Buffer.from(text);
  const decoder = new TextDecoder("utf-8", { fatal: true });
  let prefix = "";
  let snapshots = 0;
  for (let start = 0; start < encoded.length; start += chunkSize) {
    const end = Math.min(start + chunkSize, encoded.length);
    prefix += decoder.decode(encoded.subarray(start, end), { stream: end !== encoded.length });
    const complete = markBytes.filter((offset) => offset <= end).length;
    assert.deepEqual(streamedInkMarks(prefix, size), complete ? final.marks.slice(0, complete) : null);
    snapshots++;
  }
  streams.push({ format, snapshots, replyBytes: encoded.length, markBytes });
  return final.marks;
}

let passed = false;
try {
  for (const chunk of [1, 17, 211]) {
    const codex = replay(
      "compact",
      '{"mode":"done","marks":[',
      compact.map((row) => JSON.stringify(row)),
      chunk,
    );
    const claude = replay(
      "named",
      '{ "mode" : "follow", "title": "Show [a, b]", "marks" : [\n',
      named.map((row) => JSON.stringify(row, null, 2)),
      chunk,
    );
    assert.deepEqual(codex, claude);
    const anchored = replay(
      "positioned",
      '{"mode":"done","reply":"Start here","replyPosition":{"kind":"mark","id":"a"},"marks":[',
      compact.map((row) => JSON.stringify(row)),
      chunk,
    );
    assert.deepEqual(anchored, claude);
  }
  checks.push("Each complete mark matches the final plan for both formats at all tested chunk boundaries.");
  const row = JSON.stringify(named[0]);
  const start = '{"mode":"done","marks":[';
  const complete = start + row;
  const list = `${complete}]`;
  const path = [
    complete,
    ',["b","path",320,180,640,90,{"points":[',
    "[360,90]",
    ",[420,270]",
    ",[560,180]",
    "]}]",
    "]}",
  ];
  assert.deepEqual(await replayTurn(path), { changes: [["a"], ["a", "b"]], reads: 2 });
  checks.push("Each changed drawing reads settings once. A path in progress and commentary cause no extra reads.");
  const revoked = { changes: [["a"], []], reads: 1 };
  assert.deepEqual(await replayTurn([list, ',"actions"', ":["]), revoked);
  assert.deepEqual(await replayTurn([complete, " ".repeat(SCREEN_ASSISTANT_REPLY_LIMIT)]), revoked);
  assert.deepEqual(await replayTurn([complete], `${list},"actions":[]}`), revoked);
  checks.push("Late action fields, oversize deltas and a corrected final item clear the preview.");
  const hidden = "Private label";
  const escaped = `${start}["a","box",80,90,400,270,"Private\\u0020label"]]}`;
  assert.deepEqual(await replayTurn([escaped]), { changes: [["a"]], reads: 1 });
  assert.deepEqual(await replayTurn([escaped], escaped, [hidden]), { changes: [], reads: 1 });
  const redact = (text: string) => redactMcpValues(text, [hidden], redactSecrets);
  assert.equal(assistantPlan(redactScreenAnswer(escaped, redact), size)?.marks?.[0]?.text, MASKED_VALUE);
  assert.equal(redactScreenAnswer(escaped + " ".repeat(SCREEN_ASSISTANT_REPLY_LIMIT), redact), "");
  assert.equal(redactScreenAnswer(path.join(""), redact), path.join(""));
  checks.push("A new request and the final reply use current settings. An escaped private label stays hidden.");
  const preview = { reply: "Review at 14:30.", replyPosition: { kind: "near", x: 500, y: 500 } };
  const decision = JSON.stringify({
    mode: "done",
    reply: preview.reply,
    replyPosition: { kind: "near", x: 800, y: 450 },
  });
  assert.deepEqual((await replayTurn([...decision])).replies, [preview]);
  assert.deepEqual((await replayTurn([decision], '{"mode":"ignore"}')).replies, [preview, null]);
  assert.equal((await replayTurn([decision.slice(0, -1)])).replies, undefined);
  assert.equal(
    (await replayTurn([String.raw`{"mode":"done","reply":"Private\u0020label"}`], undefined, [hidden])).replies,
    undefined,
  );
  for (const extra of [
    { actions: [{ kind: "key", name: "escape" }], summary: "Close item." },
    { mode: "ask" },
    { mode: "follow" },
    { mode: "confirm" },
    { mode: "ignore" },
    { marks: named },
  ]) {
    const answer = JSON.stringify({ mode: "done", reply: "Do not show.", ...extra });
    assert.equal((await replayTurn([answer])).replies, undefined);
  }
  const misplaced = { mode: "done", reply: "Show this.", replyPosition: { kind: "near", x: 8000, y: 0 } };
  assert.deepEqual((await replayTurn([JSON.stringify(misplaced)])).replies, [{ reply: "Show this." }]);
  checks.push("Only a complete, safe answer appears early. It keeps its position. A correction removes it.");
  const display = { width: 1600, height: 900 };
  const items = [
    { kind: "rectangle", x: 320, y: 180, x2: 640, y2: 360 },
    { kind: "label", x: 480, y: 270, text: 'A "quoted" ]}, [ label' },
    {
      kind: "path",
      points: [
        [320, 450],
        [480, 540],
        [640, 450],
      ],
    },
  ];
  const edits = { tools: { line: "l", rectangle: "r", text: "t" }, items };
  const editAnswer = JSON.stringify({ mode: "done", summary: "Draw a card.", memory: "A card.", edits }, null, 1);
  const editPlan = assistantPlan(editAnswer, size, 0, undefined, display);
  assert.ok(editPlan?.actions && editPlan.edits);
  const offered: (AssistantPlan | null)[] = [];
  const texts: string[] = [];
  const watchEdits = observeInk({
    size,
    display,
    edits: (plan, text) => {
      offered.push(plan);
      texts.push(text);
    },
  });
  for (let end = 1; end <= editAnswer.length; end++)
    watchEdits(screenInkSnapshot(editAnswer.slice(0, end), redactSecrets), redactSecrets);
  assert.deepEqual(
    offered.map((plan) => plan?.edits?.items.length),
    [1, 2, 3],
  );
  for (const plan of offered) assert.deepEqual(plan?.actions, editPlan.actions.slice(0, plan?.actions?.length));
  assert.equal(offered.at(-1)?.actions?.length, editPlan.actions.length);
  for (const text of texts) {
    const wire = screenAssistantEditsText(text);
    assert.ok(wire);
    assert.deepEqual(
      screenAssistantInkEvent({ type: "screen-assistant-ink", requestId: "a", sequence: 1, text: wire }),
      {
        type: "screen-assistant-ink",
        requestId: "a",
        sequence: 1,
        text: wire,
      },
    );
    const received = assistantPlan(screenInkSnapshot(wire, redactSecrets), size, 0, undefined, display);
    assert.deepEqual(received?.actions, editPlan.actions.slice(0, received?.actions?.length));
    assert.doesNotMatch(wire, /memory/u);
  }
  const noEdits = [
    ["tools after items", { mode: "done", summary: "Draw.", edits: { items, tools: edits.tools } }],
    ["no summary", { mode: "done", edits }],
    ["question", { mode: "ask", summary: "Draw.", edits }],
    ["unknown shortcut", { mode: "done", summary: "Draw.", edits: { ...edits, tools: { rectangle: "cmd" } } }],
    ["off screen", { mode: "done", summary: "Draw.", edits: { ...edits, items: [{ ...items[0], x2: 4000 }] } }],
    ["other app input", { mode: "done", summary: "Draw.", actions: [{ kind: "key", name: "escape" }], edits }],
    ["private text", { mode: "done", summary: "Draw password=hunter2hunter2.", edits }],
  ] as const;
  for (const [reason, value] of noEdits) {
    const text = JSON.stringify(value);
    let plans = 0;
    const observe = observeInk({ size, display, edits: (plan) => (plans += plan ? 1 : 0) });
    for (let end = 1; end < text.length; end++)
      observe(screenInkSnapshot(text.slice(0, end), redactSecrets), redactSecrets);
    assert.equal(plans, 0, reason);
  }
  const wireEdit = { mode: "done", summary: "Draw.", edits };
  for (const invalid of [
    { ...wireEdit, memory: "x" },
    { ...wireEdit, mode: "confirm" },
    { ...wireEdit, summary: " " },
    { ...wireEdit, edits: { ...edits, items: [] } },
    { ...wireEdit, edits: { ...edits, items: Array.from({ length: 13 }, () => items[0]) } },
    { ...wireEdit, edits: { ...edits, command: "paste" } },
  ])
    assert.throws(() =>
      screenAssistantInkEvent({
        type: "screen-assistant-ink",
        requestId: "a",
        sequence: 1,
        text: JSON.stringify(invalid),
      }),
    );
  checks.push(
    "Each complete edit item gives the first inputs of the final plan, also after the wire format of a joined server. Unsafe or unfinished edits give none.",
  );
  const blocked = new Map([
    ["partial label", complete.slice(0, -2)],
    ["click", '["done",50,60,"Click it"]'],
    ["app action after marks", `${list},"actions":[{"kind":"click","x":400,"y":500}],"summary":"Click"}`],
    ["unfinished app action", `${list},"actions":`],
    ["app edit", `${list},"edits":{"tools":{},"items":[`],
    ["clear", `{"mode":"done","clear":true,"marks":[${row}`],
    ["remove", `${list},"remove":["a"]}`],
    ["pointer", `${start}["p","pointer",20,40,20,40]`],
    ["invalid mode", `{"mode":"ask","reply":"Proceed?","marks":[${row}`],
    ["missing mode", `{"marks":[${row}`],
    ["duplicate field", `${list},"mode":"done"}`],
    ["command in position", `${list},"replyPosition":{"kind":"mark","id":"a","actions":[]}}`],
    ["duplicate position key", `${list},"replyPosition":{"kind":"mark","id":"a","id":"b"}}`],
    ["duplicate list", `${list},"marks":[${row}]}`],
    ["duplicate ID", `${complete},${row}`],
    ["duplicate coordinate", `${start}{"id":"x","kind":"point","x":99999,"x":1,"y":2}`],
    ["malformed row", `${complete},["b","point",30}`],
    ["invalid separator", `${complete},,`],
    ["trailing comma", `${complete},]}`],
    ["extra content", `${list}}{}`],
    ["unknown option", `${start}["b","line",30,90,120,90,{"command":"paste"}]`],
    ["off screen", `${complete},["b","line",20,30,1700,30]`],
    ["nested array", `${complete},${"[".repeat(1_000)}`],
    ["oversize reply", complete + " ".repeat(SCREEN_ASSISTANT_REPLY_LIMIT)],
  ]);
  assert.deepEqual(
    streamedInkMarks(`${list},"replyPosition":{"kind":"at","x":90,"y":4000}}`, size),
    streamedInkMarks(list, size),
  );
  checks.push("A reply position outside the picture does not hide the drawing.");
  for (const [reason, prefix] of blocked) {
    assert.equal(streamedInkMarks(prefix, size), null, reason);
    checks.push(`No preview for ${reason}.`);
  }
  const full =
    start +
    Array.from({ length: SCREEN_INK_LIMIT }, (_, n) => JSON.stringify([`id${n}`, "line", 10, n, 80, n])).join(",");
  assert.equal(streamedInkMarks(full, size)?.length, SCREEN_INK_LIMIT);
  assert.equal(streamedInkMarks(`${full},[`, size), null);
  checks.push("A full drawing is allowed. A stream with another mark is rejected.");
  passed = true;
} finally {
  writeReport("screen-assistant-ink-stream", { passed, streams, checks });
}
process.stdout.write(`${JSON.stringify({ passed, checks: checks.length, streams: streams.length })}\n`);
