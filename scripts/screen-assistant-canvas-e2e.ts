import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { mkdirSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
import type { ScreenAssistantView } from "@openbot/contracts/ipc";
import { translateFor } from "@openbot/i18n";
import { sourceText } from "@openbot/i18n/source";
import { redactSecrets } from "@openbot/logging";
import { Effect } from "effect";
import { formattedScreenAnswer } from "../src/backend/agent/screen-answer-format";
import { screenAssistantPrompt, withAssistantImage } from "../src/backend/agent/screen-assistant-model";
import type { RemoteComputerUse } from "../src/main/client-computer-use";
import { readWindows } from "../src/main/computer-use-target-window";
import type { CuaDriverDaemonClient } from "../src/main/cua-driver-daemon-client";
import { ScreenAssistant } from "../src/main/screen-assistant";
import { ScreenAssistantDesktop } from "../src/main/screen-assistant-desktop";
import { assistantPlan } from "../src/main/screen-assistant-plan";
import { connectChannelE2e, waitFor, writeReport } from "./channel-e2e-support";
import { findBrowserProcessId } from "./dev-automation/cdp-client";
import { modelClients } from "./screen-assistant-mac-e2e-support";

interface CanvasTest {
  png: () => string;
  jpeg: () => string;
  obstruct: () => void;
  skipLine: (count: number) => void;
  frame: () => string;
  events: string[];
}

declare global {
  interface Window {
    testDrawing?: CanvasTest;
  }
}

export async function testCanvas(
  driver: RemoteComputerUse,
  reads: CuaDriverDaemonClient,
  provider?: "codex" | "claude",
) {
  const name = provider ? `screen-assistant-canvas-${provider}` : "screen-assistant-canvas";
  const out = resolve(".openbot-build", name);
  mkdirSync(out, { recursive: true });
  const client = await connectChannelE2e(name, "app");
  const main = client.page;
  const title = `Sketchpad ${randomUUID()}`;
  const report: {
    passed: boolean;
    events: string[];
    turns: { command: string; ms: number; error: string | null; reply: string | undefined }[];
    requests: number;
    decisions: {
      model: string;
      ms: number;
      mode?: string | undefined;
      tools?: string[] | undefined;
      points?: number[][] | undefined;
      expectedText?: boolean | undefined;
      inputs?: string[] | undefined;
    }[];
    label?: boolean;
    focusLost?: boolean;
    idleBeforeLabel?: boolean;
    validation?: string;
    blocked?: boolean;
    repairedLine?: boolean;
    checkedLines?: boolean;
    clarified?: boolean;
  } = { passed: false, events: [], turns: [], requests: 0, decisions: [] };
  try {
    const existing = new Set(main.context().pages());
    const agentId = await main.evaluate(async () => {
      const api = window.openbot;
      const current = (await api.servers.list()).find((item) => item.active);
      if (current?.kind !== "local") throw new Error("Use a local development host.");
      const windows = await api.getChatWindows();
      const agent = (await api.agent.listAgents(current.id)).find((a) => !windows.some((w) => w.agentId === a.id));
      if (!agent) throw new Error("The test needs an agent with no open chat window.");
      await api.openChatWindow({ serverId: current.id, agentId: agent.id });
      return agent.id;
    });
    const opened = await waitFor(
      main,
      "the test chat window",
      async () =>
        main
          .context()
          .pages()
          .find((p) => {
            if (existing.has(p) || !p.url().includes("window=chat")) return false;
            const query = new URL(p.url()).searchParams;
            return query.get("agent") === agentId;
          }),
      Boolean,
      10000,
    );
    assert.ok(opened);
    const page = opened;
    try {
      await page.waitForLoadState("domcontentloaded");
      const browser = page.context().browser();
      assert.ok(browser);
      const session = await browser.newBrowserCDPSession();
      const pid = findBrowserProcessId((await session.send("SystemInfo.getProcessInfo")).processInfo);
      await session.detach();
      assert.ok(pid);
      await page.bringToFront();
      const size = await page.evaluate((title) => {
        if (
          window.testDrawing ||
          innerWidth !== outerWidth ||
          innerHeight !== outerHeight ||
          innerWidth < 500 ||
          innerHeight < 550
        )
          throw new Error("Open a wide development window.");
        const canvas = document.createElement("canvas");
        canvas.width = innerWidth;
        canvas.height = innerHeight;
        canvas.id = "glide-test-canvas";
        canvas.tabIndex = 0;
        canvas.style.cssText = "position:fixed;inset:0;z-index:2147483647;outline:none;touch-action:none";
        const ctx = canvas.getContext("2d", { willReadFrequently: true });
        if (!ctx) throw new Error("No canvas.");
        ctx.fillStyle = "white";
        ctx.fillRect(0, 0, innerWidth, innerHeight);
        ctx.fillStyle = "#111";
        ctx.fillRect(innerWidth / 2 - 168, 8, 336, 56);
        ctx.fillStyle = "#e9edf4";
        ctx.fillRect(0, 84, innerWidth, 50);
        ctx.fillStyle = "#192338";
        ctx.font = "bold 18px Arial";
        ctx.fillText("Sketchpad      Path (P)      Text (N)      Esc to finish", 26, 116);
        ctx.strokeStyle = "#202020";
        ctx.lineWidth = 3;
        let tool = "";
        let skipLine = 0;
        let start: { x: number; y: number } | undefined;
        let pressed: { x: number; y: number } | undefined;
        const events: string[] = [];
        let editor: HTMLInputElement | undefined;
        const onKey = (event: KeyboardEvent) => {
          if (!event.isTrusted) return;
          const key = event.key.toLowerCase();
          if (editor && document.activeElement === editor && start) {
            if (key !== "escape") return;
            ctx.font = "20px Arial";
            ctx.fillStyle = "#202020";
            ctx.textBaseline = "middle";
            ctx.fillText(editor.value, start.x, start.y);
            events.push(`label ${editor.value}`);
            editor.remove();
            editor = undefined;
            canvas.focus();
          }
          if (document.activeElement !== canvas) return;
          event.preventDefault();
          event.stopImmediatePropagation();
          events.push(key);
          tool = key === "escape" ? "" : key;
          start = undefined;
        };
        window.addEventListener("keydown", onKey, true);
        canvas.onpointerdown = (event) => {
          if (!event.isTrusted || event.button !== 0) return;
          pressed = { x: event.clientX, y: event.clientY };
        };
        canvas.onpointerup = (event) => {
          if (!event.isTrusted || event.button !== 0) return;
          const x = event.clientX,
            y = event.clientY;
          events.push(`click ${x} ${y}`);
          if (tool === "n") {
            start = { x, y };
            editor = document.createElement("input");
            editor.id = "glide-test-label";
            editor.style.cssText = `position:fixed;left:${x}px;top:${y}px;z-index:2147483647`;
            document.body.append(editor);
            editor.focus();
            return;
          }
          const from = pressed;
          pressed = undefined;
          if (tool !== "p" || !from || Math.hypot(x - from.x, y - from.y) < 3) return;
          if (skipLine) {
            skipLine -= 1;
            ctx.fillRect(canvas.width / 2, canvas.height * 0.8, 24, 24);
            return;
          }
          ctx.beginPath();
          ctx.moveTo(from.x, from.y);
          ctx.lineTo(x, y);
          ctx.stroke();
          events.push(`line ${from.x} ${from.y} ${x} ${y}`);
        };
        window.testDrawing = {
          events,
          frame: () => {
            const pixels = ctx.getImageData(0, 0, canvas.width, canvas.height).data;
            return new Uint8Array(pixels.buffer).toBase64();
          },
          png: () => canvas.toDataURL().split(",")[1] ?? "",
          skipLine: (count) => {
            skipLine = count;
          },
          jpeg: () => canvas.toDataURL("image/jpeg", 0.78).split(",")[1] ?? "",
          obstruct: () => {
            ctx.fillStyle = "white";
            ctx.fillRect(0, 0, canvas.width, canvas.height);
            ctx.fillStyle = "#333";
            ctx.fillRect(canvas.width / 2 - 24, canvas.height / 2 - 24, 48, 48);
          },
        };
        document.title = title;
        document.body.append(canvas);
        canvas.focus();
        return { width: innerWidth, height: innerHeight, x: screenX, y: screenY };
      }, title);
      const candidates = await waitFor(
        page,
        "the visible development canvas",
        async () =>
          readWindows(await Effect.runPromise(reads.listWindows()))
            .filter(
              (w) =>
                w.pid === pid &&
                w.onScreen &&
                w.bounds.width === size.width &&
                w.bounds.height === size.height &&
                w.bounds.x === size.x &&
                w.bounds.y === size.y,
            )
            .map(({ pid, windowId, bounds, title }) => ({ pid, windowId, bounds, title })),
        (items) => items.length > 0,
        3200,
      );
      assert.equal(candidates.length, 1);
      const target = candidates[0];
      assert.ok(target, "The test must own the front window.");
      const display = target.bounds;
      assert.equal(display.width, size.width);
      assert.equal(display.height, size.height);
      class CanvasDesktop extends ScreenAssistantDesktop {
        override front() {
          return super.front().pipe(
            Effect.flatMap((window) =>
              Effect.promise(async () => {
                const flags = await page.evaluate(
                  (title) => ({
                    focused: document.hasFocus(),
                    canvas:
                      document.activeElement?.id === "glide-test-canvas" ||
                      document.activeElement?.id === "glide-test-label",
                    title: document.title === title,
                  }),
                  title,
                );
                const state = {
                  ...flags,
                  pid: window?.pid === pid,
                  id: window?.windowId === target?.windowId,
                  unchanged: window?.title === target?.title,
                };
                if (!Object.values(state).every(Boolean)) report.focusLost = true;
                assert.ok(window && Object.values(state).every(Boolean), "The test canvas lost focus.");
                return window;
              }),
            ),
          );
        }
      }
      const desktop = new CanvasDesktop({
        driver,
        windows: () => reads.listWindows(),
        target: { agentId: "test-canvas", serverId: "local" },
        display,
        coveringWindows: () => new Set(),
        toDesktop: (r) => r,
        serverName: "Test",
        agentName: "Test",
        permitted: () => !page.isClosed(),
      });
      let done = Promise.withResolvers<ScreenAssistantView>();
      const live = provider ? await modelClients(provider) : null;
      const model = live?.model;
      const decisions: unknown[] = [];
      const prompts: string[] = [];
      let jpeg = "";
      let obstruct = false;
      const assistant = new ScreenAssistant({
        desktop,
        surface: {
          display,
          panel: () => ({ x: display.x + display.width / 2 - 168, y: display.y + 8, width: 336, height: 56 }),
          cursor: () => ({ x: 0, y: 0 }),
        },
        translate: translateFor("en"),
        sharing: () => true,
        capture: () =>
          Effect.tryPromise({
            try: async () => {
              const { pixels, image } = await page.evaluate(
                (live) => ({ pixels: window.testDrawing?.frame(), image: live ? window.testDrawing?.jpeg() : "" }),
                !!live,
              );
              assert.ok(pixels);
              jpeg = image ?? "";
              return { ...size, bgra: Uint8Array.fromBase64(pixels) };
            },
            catch: () => new Error("No test canvas."),
          }),
        encode: () => ({ size, jpeg: live ? jpeg : "fixture" }),
        step: (prompt, image) =>
          Effect.gen(function* () {
            report.requests++;
            prompts.push(prompt);
            if (!live || !provider || !model) {
              if (obstruct) yield* Effect.promise(() => page.evaluate(() => window.testDrawing?.obstruct()));
              const decision = decisions.shift();
              assert.ok(decision);
              return { model: "fixture", text: JSON.stringify(decision) };
            }
            assert.ok(image && report.requests <= 8);
            const start = performance.now();
            const answer = yield* withAssistantImage(image, (paths) =>
              formattedScreenAnswer(provider, (schema) =>
                live.clients.generate(
                  provider,
                  model,
                  redactSecrets(screenAssistantPrompt(provider, prompt)),
                  undefined,
                  paths,
                  schema,
                  "screen",
                ),
              ),
            ).pipe(Effect.mapError(() => new Error("The model request failed.")));
            const text = redactSecrets(answer);
            const plan = assistantPlan(text, size);
            report.decisions.push({
              model: model.id,
              ms: Math.round(performance.now() - start),
              mode: plan?.mode,
              tools: plan?.edits ? Object.values(plan.edits.tools) : undefined,
              points: plan?.actions?.flatMap((a) =>
                a.kind === "click"
                  ? [[Math.round((a.x * size.width) / 1000), Math.round((a.y * size.height) / 1000)]]
                  : [],
              ),
              expectedText: plan?.edits?.items.every((e) => e.kind !== "label" || e.text === "A"),
              inputs: plan?.actions?.map((a) => a.kind),
            });
            report.validation = "decision";
            assert.ok(plan && !plan.marks?.length && !plan.repeat);
            if (plan.actions) {
              report.validation = "tools";
              assert.ok(plan.edits?.items.length);
              for (const edit of plan.edits.items) {
                if (edit.kind === "label") assert.ok(plan.edits.tools.text === "n" && edit.text === "A");
                else assert.ok(edit.kind !== "arrow" && plan.edits.tools.line === "p");
              }
              report.validation = "coordinates";
              for (const input of plan.actions)
                if (input.kind === "click")
                  assert.ok((input.y * size.height) / 1000 > 145 && input.x > 25 && input.x < 975 && input.y < 975);
            }
            report.validation = "accepted";
            return { model: model.id, text };
          }),
        publish: (view) => {
          if (!view.busy) done.resolve(view);
        },
        preview: () => {},
        dispose: () => {},
      });
      try {
        const turn = async (command: string, ...planned: unknown[]) => {
          const started = performance.now();
          done = Promise.withResolvers<ScreenAssistantView>();
          if (!live) decisions.push(...planned);
          assistant.command({ kind: "say", text: command, voice: true });
          const view = await done.promise;
          report.turns.push({
            command,
            ms: Math.round(performance.now() - started),
            reply: view.reply?.text,
            error: view.error,
          });
          assert.equal(view.marks.length, 0);
          assert.equal(decisions.length, 0);
          return view;
        };
        const events = async () => (await page.evaluate(() => window.testDrawing?.events)) ?? [];
        const { width, height } = size;
        const cx = Math.round(width / 2);
        const cy = Math.round(height / 2) + 45;
        const points = [
          [cx, cy - 100],
          [cx + 120, cy + 100],
          [cx - 120, cy + 100],
          [cx, cy - 100],
        ];
        const draw = {
          mode: "done",
          summary: "Draw a triangle.",
          edits: { tools: { line: "p" }, items: [{ kind: "path", points }] },
          memory: "Label the shape on request.",
        };
        const drawn = await turn(
          "Draw a large triangle in the middle of the open Sketchpad document with the path tool.",
          draw,
        );
        assert.equal(drawn.error, null);
        const lines = (await events()).filter((event) => event.startsWith("line "));
        assert.equal(lines.length, 3);
        const vertices = lines.map((line) => line.split(" ").slice(1).map(Number));
        const ends = vertices.flatMap((line) => [line.slice(0, 2).join(","), line.slice(2).join(",")]);
        const corners = [...new Set(ends)].map((pair) => {
          const [x, y] = pair.split(",").map(Number);
          assert.ok(x !== undefined && y !== undefined);
          return { x, y };
        });
        assert.equal(corners.length, 3);
        assert.ok(ends.every((end) => ends.filter((item) => item === end).length === 2));
        if (!live) {
          const before = (await events()).length;
          const choice = await turn("Choose a side for the label.", { mode: "ask", reply: "Left or right?" });
          assert.equal(choice.reply?.text, "Left or right?");
          const answer = await turn("Left.", {
            mode: "done",
            reply: "Left selected.",
            memory: "Place the label to the left of the center.",
          });
          assert.equal(answer.error, null);
          assert.match(prompts.at(-1) ?? "", /Left or right/u);
          assert.equal((await events()).length, before);
          report.clarified = true;
        }
        await new Promise<void>((complete, reject) => {
          const finish = () => {
            if (driver.active()) return;
            unsubscribe();
            clearTimeout(timer);
            complete();
          };
          const unsubscribe = driver.onChanged(finish);
          const timer = setTimeout(() => {
            unsubscribe();
            reject(new Error("The driver session stayed open."));
          }, 8000);
          finish();
        });
        report.idleBeforeLabel = true;
        const label = live ? "A" : "North";
        const labeled = await turn(`Add the text label "${label}" inside it using the text tool.`, {
          mode: "done",
          summary: "Add a label.",
          edits: { tools: { text: "n" }, items: [{ kind: "label", x: cx - 29, y: cy + 32, text: label }] },
        });
        assert.equal(labeled.error, null);
        const trace = await events();
        const labelIndex = trace.indexOf(`label ${label}`);
        assert.ok(labelIndex > 0);
        const position = trace[labelIndex - 1] ?? "";
        assert.match(position, /^click /u);
        const [x, y] = position.slice(6).split(" ").map(Number);
        assert.ok(x !== undefined && y !== undefined);
        const sides = corners.map((a, i) => {
          const b = corners[(i + 1) % corners.length];
          assert.ok(b);
          return (b.x - a.x) * (y - a.y) - (b.y - a.y) * (x - a.x);
        });
        assert.ok(
          sides.every((side) => side > 0) || sides.every((side) => side < 0),
          "The label must be inside the triangle.",
        );
        report.label = true;
        const png = await page.evaluate(() => window.testDrawing?.png());
        assert.ok(png);
        writeFileSync(resolve(out, "canvas.png"), Buffer.from(png, "base64"));
        if (!live) {
          const before = (await events()).length;
          obstruct = true;
          const marker = {
            mode: "done",
            summary: "Add a label.",
            edits: { tools: { text: "n" }, items: [{ kind: "label", x: cx, y: Math.round(height / 2), text: "B" }] },
          };
          assert.equal((await turn("Add another label.", marker)).error, sourceText("error.computerUse.changed"));
          assert.equal((await events()).length, before);
          report.blocked = true;
          obstruct = false;
          await page.evaluate(() => window.testDrawing?.skipLine(1));
          const line = {
            mode: "done",
            summary: "Add a line.",
            edits: {
              tools: { line: "p" },
              items: [{ kind: "line", x: cx - 100, y: cy + 100, x2: cx + 100, y2: cy + 100 }],
            },
          };
          const recovery = "Only part of the line is drawn. Should I draw it again?";
          const repaired = await turn("Draw a line below the triangle.", line, line);
          assert.equal(repaired.error, null);
          assert.equal(repaired.reply?.text ?? null, null);
          const repairPrompt = prompts.at(-1) ?? "";
          assert.match(repairPrompt, /Draw only the parts that are really missing/u);
          assert.match(repairPrompt, /\\"kind\\":\\"line\\"|"kind":"line"/u);
          assert.equal((await events()).slice(before).filter((event) => event.startsWith("line ")).length, 1);
          report.repairedLine = true;
          const lower = {
            ...line,
            edits: { ...line.edits, items: line.edits.items.map((item) => ({ ...item, y: cy + 130, y2: cy + 130 })) },
          };
          await page.evaluate(() => window.testDrawing?.skipLine(2));
          const failed = await turn("Draw a lower line.", lower, lower, { mode: "done", reply: recovery });
          assert.equal(failed.error, null);
          assert.equal(failed.reply?.text, recovery);
          assert.match(prompts.at(-1) ?? "", /did not change as expected/u);
          assert.equal((await events()).slice(before).filter((event) => event.startsWith("click ")).length, 1);
          assert.equal((await turn("Try the line now.", lower)).error, null);
          assert.equal((await events()).slice(before).filter((event) => event.startsWith("line ")).length, 2);
          report.checkedLines = true;
        }
        report.passed = true;
      } finally {
        await Effect.runPromise(assistant.stop());
        assistant.close();
        if (live) await Effect.runPromise(live.clients.dispose());
      }
    } finally {
      try {
        report.events = await page.evaluate(() => window.testDrawing?.events ?? []);
      } finally {
        if (!page.isClosed()) await page.close();
      }
    }
  } finally {
    await client.close();
    writeReport(name, report);
  }
}
