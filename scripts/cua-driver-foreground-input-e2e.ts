import assert from "node:assert/strict";
import { type ChildProcess, execFileSync, spawn } from "node:child_process";
import { existsSync, mkdirSync, writeFileSync } from "node:fs";
import { mkdtemp, rm } from "node:fs/promises";
import { connect, createServer, type Socket } from "node:net";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { Readable } from "node:stream";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StdioClientTransport } from "@modelcontextprotocol/sdk/client/stdio.js";
import { type DynamicRecord, isDynamicRecord } from "@openbot/contracts/runtime-values";
import { Effect } from "effect";
import { agentDisplayEnvironment, hasSeparateAgentDisplay } from "../src/main/agent-display";
import { CuaDriverActionTap } from "../src/main/cua-driver-action-tap";
import { CuaDriverRuntime, cuaDriverSendsForegroundInput } from "../src/main/cua-driver-runtime";
import { parseAnswerLine } from "../src/main/cua-driver-structured-text";

const ROOT = resolve(import.meta.dirname, "..");
const OUT = join(ROOT, ".openbot-build/cua-driver-foreground-input-e2e");
const DRIVER =
  process.env.OPENBOT_CUA_DRIVER_PATH ?? join(ROOT, "build/cua-driver", process.platform, process.arch, "cua-driver");
const ELECTRON = join(ROOT, "node_modules/electron/dist/electron");
const WINDOW_MANAGER = join(ROOT, "scripts/cua-driver-foreground-input-e2e-wm.py");
const WINDOW_TITLE = "OpenBot foreground input e2e";
const SECOND_WINDOW_TITLE = "OpenBot foreground input e2e second agent";
const DEADLINE_MS = 20_000;

const PROBE_MAIN = `
const { app, BrowserWindow } = require("electron");
app.whenReady().then(async () => {
  const window = new BrowserWindow({ width: 600, height: 360, x: Number(process.env.PROBE_X), y: 0, title: process.env.PROBE_TITLE });
  window.on("page-title-updated", (event) => event.preventDefault());
  await window.loadURL("data:text/html,<div id=field contenteditable=true style='width:560px;height:300px'></div><script>field.focus()</script>");
  window.focus();
  setInterval(async () => {
    const text = await window.webContents.executeJavaScript("field.textContent");
    process.stdout.write("TEXT " + JSON.stringify(text) + "\\n");
  }, 200);
});
`;

interface ScriptReport {
  listed: boolean;
  namedInInstructions: boolean;
  refused: boolean;
  typedBySteps: string;
}

interface ElementRouteReport {
  name: string;
  args: DynamicRecord;
  sent: DynamicRecord | undefined;
}

interface Report {
  display: string;
  separateAgentDisplay: boolean;
  foregroundInput: boolean;
  driver: string;
  hiddenTools: string[];
  deliveryModeTools: string[];
  calls: {
    agent: number;
    name: string;
    sent: DynamicRecord;
    mode: unknown;
    path: unknown;
    ok: unknown;
    typed: string[];
    answer: string;
  }[];
  masterDevices: string[];
  hovers: { sent: DynamicRecord; refused: boolean; typed: string }[];
  scripts: ScriptReport | null;
  elementRoutes: ElementRouteReport[];
  passed: boolean;
}

function waitFor<T>(read: () => T | null, what: string): Promise<T> {
  return new Promise((done, fail) => {
    const started = Date.now();
    const timer = setInterval(() => {
      const value = read();
      if (value !== null) {
        clearInterval(timer);
        done(value);
      } else if (Date.now() - started > DEADLINE_MS) {
        clearInterval(timer);
        fail(new Error(`Timed out waiting for ${what}.`));
      }
    }, 50);
  });
}

class LineClient {
  readonly #socket: Socket;
  #buffer = "";
  readonly #lines: string[] = [];

  constructor(path: string) {
    this.#socket = connect(path);
    this.#socket.on("data", (chunk) => {
      this.#buffer += chunk.toString("utf8");
      let newline = this.#buffer.indexOf("\n");
      while (newline >= 0) {
        this.#lines.push(this.#buffer.slice(0, newline));
        this.#buffer = this.#buffer.slice(newline + 1);
        newline = this.#buffer.indexOf("\n");
      }
    });
  }

  async request(body: DynamicRecord): Promise<DynamicRecord> {
    this.#socket.write(`${JSON.stringify(body)}\n`);
    const line = await waitFor(() => this.#lines.shift() ?? null, `an answer to ${JSON.stringify(body).slice(0, 80)}`);
    const parsed = parseAnswerLine(line);
    assert.ok(parsed, "The driver answer is not an object.");
    return parsed;
  }

  close(): void {
    this.#socket.destroy();
  }
}

function onLines(stream: Readable | null, read: (line: string) => void): void {
  let buffer = "";
  stream?.on("data", (chunk: Buffer) => {
    buffer += chunk.toString("utf8");
    let newline = buffer.indexOf("\n");
    while (newline >= 0) {
      read(buffer.slice(0, newline));
      buffer = buffer.slice(newline + 1);
      newline = buffer.indexOf("\n");
    }
  });
}

async function startXvfb(children: ChildProcess[]): Promise<string> {
  const xvfb = spawn("Xvfb", ["-displayfd", "3", "-screen", "0", "1280x800x24", "-nolisten", "tcp"], {
    stdio: ["ignore", "ignore", "ignore", "pipe"],
  });
  children.push(xvfb);
  let display: string | null = null;
  let exited = false;
  xvfb.once("exit", () => {
    exited = true;
  });
  const displayPipe = xvfb.stdio[3];
  onLines(displayPipe instanceof Readable ? displayPipe : null, (line) => {
    display = `:${line.trim()}`;
  });
  const started = await waitFor(() => (exited ? "exited" : display), "Xvfb");
  assert.notEqual(started, "exited", "Xvfb exited before it chose a display.");
  return started;
}

function structured(answer: DynamicRecord): DynamicRecord {
  const result = isDynamicRecord(answer.result) ? answer.result : {};
  return isDynamicRecord(result.structuredContent) ? result.structuredContent : {};
}

function deliveryOf(answer: DynamicRecord): { mode: unknown; path: unknown } {
  const content = structured(answer);
  const delivery = isDynamicRecord(content.delivery) ? content.delivery : {};
  return { mode: delivery.mode ?? content.delivery_mode ?? null, path: delivery.path ?? content.path ?? null };
}

function serverTap(foregroundInput: boolean): CuaDriverActionTap {
  return new CuaDriverActionTap(
    Date.now,
    undefined,
    null,
    foregroundInput,
    process.platform,
    () => false,
    hasSeparateAgentDisplay(process.platform),
  );
}

const ELEMENT_TREE = [
  '- frame = "files"',
  '  - [0] menu item "Show Hidden" [actions=[click]]',
  '  - [1] text "/files" (description "Folder location bar") value="/files" [actions=[activate]]',
  '  - [2] combo box "Copy" [actions=[press]]',
  '  - [3] text "Search" [actions=[activate,click]]',
].join("\n");
const NO_CHANGE = { since_status: "no_change", since: "s00000001", tree_diff: "no change since s00000001" };
const DIFF = { since_status: "diff", since: "s00000002", tree_diff: '+ [1] menu item "Paste" [actions=[click]]' };
const ELEMENT_READS = [
  { snapshot_id: "s00000001", tree_markdown: ELEMENT_TREE },
  { snapshot_id: "s00000002", ...NO_CHANGE },
  { snapshot_id: "s00000003", ...DIFF },
];

async function elementRoutesCase(directory: string): Promise<ElementRouteReport[]> {
  const upstream = join(directory, "recorded.sock");
  const forwarded: DynamicRecord[] = [];
  const unread = [...ELEMENT_READS];
  const deliveryMode = { input_schema: { properties: { delivery_mode: {} } } };
  const tools = ["click", "type_text", "run_steps"].map((name) => ({ name, ...deliveryMode }));
  const driver = createServer((socket) => {
    onLines(socket, (line) => {
      const request = parseAnswerLine(line);
      if (!request) return;
      const args = isDynamicRecord(request.args) ? request.args : {};
      const reads = request.name === "get_window_state";
      const structuredContent = { pid: 1, window_id: 2, ...(reads ? unread.shift() : {}) };
      if (!reads) forwarded.push(args);
      const result = request.method === "list" ? { tools } : { content: [], structuredContent };
      socket.write(`${JSON.stringify({ ok: true, result })}\n`);
    });
  });
  await new Promise<void>((done) => driver.listen(upstream, done));
  const tap = serverTap(true);
  const window = { pid: 1, window_id: 2 };
  const click = (token: string, mode: DynamicRecord = {}) => ({
    name: "click",
    args: { ...window, element_token: token, ...mode },
  });
  const foreground = { delivery_mode: "foreground" };
  const checked = { expect: [{ name: "Close" }], timeout_ms: 5 };
  const requests: { name: string; args: DynamicRecord; expect: DynamicRecord }[] = [
    { ...click("s00000001:0"), expect: {} },
    { ...click("s00000001:0", foreground), expect: foreground },
    { ...click("s00000001:1"), expect: foreground },
    { ...click("s00000001:2"), expect: foreground },
    { ...click("s00000001:3"), expect: {} },
    { ...click("s00000002:0"), expect: {} },
    { ...click("s00000002:1"), expect: foreground },
    { ...click("s00000003:1"), expect: {} },
    { ...click("s0000000f:1"), expect: {} },
    { name: "click", args: { ...window, x: 1, y: 2 }, expect: foreground },
    { name: "type_text", args: { ...window, text: "a", delivery_mode: "background" }, expect: foreground },
    {
      name: "run_steps",
      args: {
        ...window,
        steps: [
          { click: { role: "menu", name: "View" } },
          { tool: "click", args: { name: "Show Hidden", ...foreground } },
          { tool: "click", args: { x: 1, y: 2 }, ...checked },
          { tool: "type_text", text: "a", ...checked },
          { type_text: { text: "b", delivery_mode: "background" } },
        ],
      },
      expect: {
        foreground_fallback: true,
        steps: [
          { click: { role: "menu", name: "View" } },
          { tool: "click", args: { name: "Show Hidden", ...foreground } },
          { tool: "click", args: { x: 1, y: 2, ...foreground }, ...checked },
          { tool: "type_text", args: { text: "a", ...foreground }, ...checked },
          { tool: "type_text", args: { text: "b", ...foreground } },
        ],
      },
    },
  ];
  const tapSocket = join(directory, "recorded-tap.sock");
  await Effect.runPromise(tap.listen({ upstream, tap: tapSocket }));
  const client = new LineClient(tapSocket);
  try {
    await client.request({ method: "list" });
    for (const _read of ELEMENT_READS) await client.request({ method: "call", name: "get_window_state", args: window });
    const report: ElementRouteReport[] = [];
    for (const { name, args, expect } of requests) {
      await client.request({ method: "call", name, args });
      const sent = forwarded.at(-1);
      report.push({ name, args, sent });
      assert.deepEqual(sent, { ...args, ...expect }, `The route of ${JSON.stringify(args)}`);
    }
    return report;
  } finally {
    client.close();
    await Effect.runPromise(tap.close());
    driver.close();
  }
}

async function scriptsCase(
  directory: string,
  display: string,
  target: DynamicRecord,
  typedText: () => string,
): Promise<ScriptReport> {
  const foregroundInput = cuaDriverSendsForegroundInput(process.platform);
  const runtime = new CuaDriverRuntime({
    executable: DRIVER,
    endpoint: { kind: "unix-socket", directory: join(directory, "runtime") },
    stateDirectory: join(directory, "runtime-home"),
    supported: true,
    hostBundleId: "run.openbot.foreground-input-e2e",
    platform: process.platform,
    drawsCursor: false,
    actionTap: serverTap(foregroundInput),
    foregroundInput,
  });
  const client = new Client({ name: "foreground-input-e2e", version: "1.0.0" });
  try {
    await Effect.runPromise(runtime.start());
    const config = runtime.mcpServerConfig("agent");
    assert.ok(config, "The driver gave no MCP configuration.");
    const env: Record<string, string> = { PATH: process.env.PATH ?? "", HOME: directory, DISPLAY: display };
    for (const entry of config.env) env[entry.key] = entry.value;
    await client.connect(
      new StdioClientTransport({ command: config.command, args: config.args, env, stderr: "ignore" }),
    );
    const { tools } = await client.listTools();
    const script = await client.callTool({ name: "run_script", arguments: { script: "return 1" } });
    const before = typedText();
    await client.callTool({
      name: "run_steps",
      arguments: { ...target, steps: [{ tool: "type_text", args: { text: "g" } }] },
    });
    const typedBySteps = await waitFor(() => (typedText() === before ? null : typedText()), "the text of run_steps");
    return {
      listed: tools.some((tool) => tool.name === "run_script"),
      namedInInstructions: (client.getInstructions() ?? "").includes("run_script"),
      refused: script.isError === true,
      typedBySteps,
    };
  } finally {
    await client.close().catch(() => undefined);
    await Effect.runPromise(runtime.stop());
  }
}

async function main(): Promise<void> {
  assert.equal(process.platform, "linux", "This check runs on Linux only.");
  assert.ok(existsSync(DRIVER), `Install the driver first with bun run prepare:cua-driver (${DRIVER}).`);
  mkdirSync(OUT, { recursive: true });
  const work = await mkdtemp(join(tmpdir(), "openbot-foreground-e2e-"));
  const children: ChildProcess[] = [];
  let tap: CuaDriverActionTap | null = null;
  const report: Report = {
    display: "",
    separateAgentDisplay: false,
    foregroundInput: false,
    driver: DRIVER,
    hiddenTools: [],
    deliveryModeTools: [],
    calls: [],
    masterDevices: [],
    hovers: [],
    scripts: null,
    elementRoutes: [],
    passed: false,
  };
  let client: LineClient | null = null;
  let secondClient: LineClient | null = null;
  try {
    const display = await startXvfb(children);
    report.display = display;
    delete process.env.WAYLAND_DISPLAY;
    process.env.OPENBOT_AGENT_DISPLAY = display;
    report.separateAgentDisplay = hasSeparateAgentDisplay(process.platform);
    report.foregroundInput = cuaDriverSendsForegroundInput(process.platform);
    assert.ok(report.separateAgentDisplay, "The Xvfb display is the separate agent display, as on a server.");
    assert.ok(report.foregroundInput, "A separate Xvfb agent display gets foreground input.");
    tap = serverTap(report.foregroundInput);
    report.elementRoutes = await elementRoutesCase(work);
    const { ELECTRON_RUN_AS_NODE: _electronAsNode, ...inherited } = process.env;
    const env = {
      ...inherited,
      ...agentDisplayEnvironment(process.platform),
      CUA_DRIVER_EMBEDDED: "1",
      CUA_DRIVER_RS_TELEMETRY_ENABLED: "0",
    };
    const windowManager = spawn("python3", ["-I", WINDOW_MANAGER], { env, stdio: ["ignore", "pipe", "ignore"] });
    children.push(windowManager);
    let managerReady = false;
    onLines(windowManager.stdout, (line) => {
      if (line === "ready") managerReady = true;
    });
    await waitFor(() => (managerReady ? true : null), "the window manager stand-in");

    writeFileSync(join(work, "package.json"), JSON.stringify({ name: "foreground-probe", main: "main.js" }));
    writeFileSync(join(work, "main.js"), PROBE_MAIN);
    const typed: [string, string] = ["", ""];
    const probesReady: [boolean, boolean] = [false, false];
    const probeWindows = [
      { title: SECOND_WINDOW_TITLE, x: 640, index: 1 },
      { title: WINDOW_TITLE, x: 0, index: 0 },
    ] as const;
    for (const probeWindow of probeWindows) {
      const probe = spawn(
        ELECTRON,
        ["--no-sandbox", "--ozone-platform=x11", `--user-data-dir=${join(work, `probe-${probeWindow.index}`)}`, work],
        {
          env: { ...env, PROBE_TITLE: probeWindow.title, PROBE_X: String(probeWindow.x) },
          stdio: ["ignore", "pipe", "ignore"],
        },
      );
      children.push(probe);
      onLines(probe.stdout, (line) => {
        if (!line.startsWith("TEXT ")) return;
        typed[probeWindow.index] = JSON.parse(line.slice(5));
        probesReady[probeWindow.index] = true;
      });
      await waitFor(() => (probesReady[probeWindow.index] ? true : null), `the probe window ${probeWindow.title}`);
    }

    const driverSocket = join(work, "driver.sock");
    const tapSocket = join(work, "tap.sock");
    children.push(spawn(DRIVER, ["serve", "--socket", driverSocket, "--no-overlay"], { env, stdio: "ignore" }));
    await waitFor(() => (existsSync(driverSocket) ? true : null), "the driver socket");
    await Effect.runPromise(tap.listen({ upstream: driverSocket, tap: tapSocket }));
    client = new LineClient(tapSocket);
    secondClient = new LineClient(tapSocket);

    const listed = await client.request({ method: "list" });
    const tools = isDynamicRecord(listed.result) && Array.isArray(listed.result.tools) ? listed.result.tools : [];
    const names = tools.flatMap((tool) => (isDynamicRecord(tool) && typeof tool.name === "string" ? [tool.name] : []));
    report.hiddenTools = ["parallel_mouse_drag", "set_agent_cursor_enabled"].filter((name) => !names.includes(name));
    report.deliveryModeTools = tools.flatMap((tool) =>
      isDynamicRecord(tool) &&
      typeof tool.name === "string" &&
      isDynamicRecord(tool.input_schema) &&
      isDynamicRecord(tool.input_schema.properties) &&
      tool.input_schema.properties.delivery_mode !== undefined
        ? [tool.name]
        : [],
    );
    assert.ok(!names.includes("parallel_mouse_drag"), "parallel_mouse_drag stays hidden in foreground mode.");
    assert.ok(report.deliveryModeTools.includes("type_text"), "type_text advertises delivery_mode.");

    const windows = await client.request({ method: "call", name: "list_windows", args: {} });
    const listedWindows = structured(windows).windows;
    const findWindow = (title: string) => {
      const found = (Array.isArray(listedWindows) ? listedWindows : []).find(
        (entry) => isDynamicRecord(entry) && entry.title === title,
      );
      assert.ok(isDynamicRecord(found), `The window ${title} is listed: ${JSON.stringify(windows).slice(0, 400)}`);
      return { pid: found.pid, window_id: found.window_id ?? found.id };
    };
    const window = findWindow(WINDOW_TITLE);
    const secondWindow = findWindow(SECOND_WINDOW_TITLE);
    const pid = window.pid;
    const windowId = window.window_id;

    const calls: { name: string; args: DynamicRecord; expect: string }[] = [
      { name: "type_text", args: { pid, window_id: windowId, text: "abc" }, expect: "abc" },
      {
        name: "run_steps",
        args: {
          pid,
          window_id: windowId,
          steps: [{ tool: "type_text", args: { text: "de", delivery_mode: "background" } }],
        },
        expect: "abcde",
      },
      {
        name: "run_steps",
        args: { pid, window_id: windowId, steps: [{ tool: "type_text", args: { text: "f" } }] },
        expect: "abcdef",
      },
    ];
    for (const call of calls) {
      const answer = await client.request({ method: "call", name: call.name, args: call.args });
      const delivery = deliveryOf(answer);
      const arrived = await waitFor(
        () => (typed[0] === call.expect ? typed[0] : null),
        `the text ${call.expect}`,
      ).catch(() => typed[0]);
      report.calls.push({
        agent: 1,
        name: call.name,
        sent: call.args,
        ...delivery,
        ok: answer.ok,
        typed: [arrived, typed[1]],
        answer: JSON.stringify(answer.result).slice(0, 1500),
      });
      assert.equal(
        arrived,
        call.expect,
        `${call.name} typed into the Electron window: ${JSON.stringify(answer).slice(0, 600)}`,
      );
    }
    const at = { x: 100, y: 100, target: { kind: "window", pid, window_id: windowId } };
    const typeStep = { tool: "type_text", args: { text: "x" } };
    const hoverSteps: DynamicRecord[] = [
      { tool: "move_cursor", args: at },
      { tool: "hover", ...at },
      { hover: at },
      { mouse_move: at },
    ];
    const hovers = [
      { name: "move_cursor", args: at },
      ...hoverSteps.map((step) => ({
        name: "run_steps",
        args: { pid, window_id: windowId, steps: [typeStep, step] },
      })),
    ];
    await client.request({ method: "call", name: "get_window_state", args: { pid, window_id: windowId } });
    for (const { name, args } of hovers) {
      const answer = await client.request({ method: "call", name, args });
      report.hovers.push({ sent: args, refused: answer.ok === false, typed: typed[0] });
      assert.equal(answer.ok, false, `The tap refuses a window hover: ${JSON.stringify(args)}`);
    }
    process.env.DISPLAY = display;
    report.scripts = await scriptsCase(work, display, { pid, window_id: windowId }, () => typed[0]);
    assert.deepEqual(
      report.scripts,
      { listed: false, namedInInstructions: false, refused: true, typedBySteps: "abcdefg" },
      "The runtime offers run_steps and not run_script.",
    );

    const firstAgent = client;
    const secondAgent = secondClient;
    const together = [
      { agent: 1, client: firstAgent, args: { ...window, text: "one" } },
      { agent: 2, client: secondAgent, args: { ...secondWindow, text: "two" } },
    ];
    const answers = await Promise.all(
      together.map((entry) => entry.client.request({ method: "call", name: "type_text", args: entry.args })),
    );
    const expected = ["abcdefgone", "two"];
    const arrived = await waitFor(
      () => (typed[0] === expected[0] && typed[1] === expected[1] ? typed : null),
      "the text of two agents in their own windows",
    ).catch(() => typed);
    together.forEach((entry, index) => {
      const answer = answers[index] ?? {};
      report.calls.push({
        agent: entry.agent,
        name: "type_text",
        sent: entry.args,
        ...deliveryOf(answer),
        ok: answer.ok,
        typed: [...arrived],
        answer: JSON.stringify(answer.result).slice(0, 1500),
      });
    });
    assert.deepEqual(arrived, expected, "Each agent's text reached its own window when two agents typed together.");
    report.masterDevices = execFileSync("python3", ["-I", WINDOW_MANAGER, "masters"], { env, encoding: "utf8" })
      .split("\n")
      .filter(Boolean);
    assert.ok(!report.masterDevices.some((name) => name.startsWith("CUA")), "The driver added no extra master device.");
    report.passed = true;
  } finally {
    writeFileSync(join(OUT, "report.json"), `${JSON.stringify(report, null, 2)}\n`);
    client?.close();
    secondClient?.close();
    if (tap) await Effect.runPromise(tap.close());
    for (const child of children.reverse()) child.kill();
    await rm(work, { recursive: true, force: true });
  }
}

await main();
process.stdout.write(`Wrote ${join(OUT, "report.json")}\n`);
