import assert from "node:assert/strict";
import type { ScreenAssistantView } from "@openbot/contracts/ipc";
import { argument, connectChannelE2e, waitFor, writeReport } from "./channel-e2e-support";
import {
  glideClearDrawings,
  glideInk,
  glideOpenPanel,
  glidePanels,
  glideTextField,
  glideWaitForSend,
  openTestGlide,
} from "./glide-panel-e2e-support";

const service = argument("service") ?? "app";
assert.ok(service === "app" || service === "test-client");
const suite = argument("suite") ?? "local";
assert.ok(suite === "local" || suite === "shapes" || suite === "provider");
assert.ok(
  suite === "local" || process.argv.includes("--live-provider"),
  "Use --live-provider to allow model requests.",
);
const name = `screen-assistant-response-${suite}-${service}`;
const shapes = [
  ["left", "On the overlay draw a blue box labeled Intake on the left.", "box", "Intake"],
  ["ellipse", "Draw a red ellipse at 70%, 40% on the overlay.", "ellipse"],
  ["arrow", "On the overlay draw an arrow from 20%, 30% to 80%, 65%.", "arrow"],
  [
    "row",
    "On the overlay draw three boxes in a row labeled Input, Process, Output.",
    "box",
    "Input",
    "Process",
    "Output",
  ],
  ["flow", "On the overlay draw a flow: Read -> Check -> Save.", "arrow", "Read", "Check", "Save"],
  ["label", 'On the overlay put the text "Ready" at 25%, 75%.', "label", "Ready"],
] as const;
const complex = [
  [
    "clock",
    "Show the reply Ready to sketch. On the right, draw a small live clock and a checklist underneath with two checked items, Draw the face and Add the hands. Keep it all on the overlay.",
    "clock",
    "Draw the face",
    "Add the hands",
  ],
  [
    "checklist",
    "On the overlay draw a small live clock in the upper left and a checklist beside it. Check the first two items, Pack and Board. Leave Arrive unchecked.",
    "clock",
    "Pack",
    "Board",
    "Arrive",
  ],
  [
    "launch",
    "Draw a live clock with two checked tasks below it, Review and Publish. Put them all inside a large rounded box on the overlay.",
    "clock",
    "Review",
    "Publish",
  ],
] as const;
const local = Array.from({ length: 6 }, (_, i) => [`pointer-${i}`, "Show your cursor", "pointer"] as const);
interface EventSample {
  start: number;
  receipt?: number;
  feedbackFrame?: number;
  view?: ScreenAssistantView;
  settled?: number;
}
interface DrawingFrame {
  count: number;
  received: number;
  frame: number;
}
interface Probe extends Window {
  responseSample?: EventSample;
  drawingUpdates?: DrawingFrame[];
}
const result: { passed: boolean; suite: string; attempts: number; samples: object[] } = {
  passed: false,
  suite,
  attempts: 0,
  samples: [],
};
const client = await connectChannelE2e(name, service);
const { page } = client;
try {
  assert.ok(!glideInk(page));
  for (const p of glidePanels(page)) assert.equal(await p.getByRole("region").count(), 0);
  const target = await openTestGlide(page, suite === "provider" ? (argument("provider") ?? "codex") : undefined);
  const panel = await glideOpenPanel(page);
  try {
    await panel.evaluate(() => {
      const now = () => Date.now();
      const host: Probe = window;
      window.addEventListener(
        "submit",
        (event) => {
          const sample: EventSample = { start: now() };
          host.responseSample = sample;
          const form = event.target;
          if (!(form instanceof HTMLFormElement)) return;
          const observer = new MutationObserver(() => {
            if (host.responseSample !== sample || form.getAttribute("aria-busy") !== "true") return;
            observer.disconnect();
            sample.receipt = now();
            requestAnimationFrame(() => {
              sample.feedbackFrame = now();
            });
          });
          observer.observe(form, { attributes: true, attributeFilter: ["aria-busy"] });
          requestAnimationFrame(() => requestAnimationFrame(() => observer.disconnect()));
        },
        true,
      );
      window.openbot.screenAsk.onAssistantView((view) => {
        const sample = host.responseSample;
        if (!sample || sample.settled !== undefined) return;
        sample.view = view;
        if (view.busy || view.confirmation || view.queued) return;
        if (view.marks.length || view.error || view.reply) sample.settled = now();
      });
    });
    let installed = false;
    for (const [key, text, kind, ...expected] of suite === "local" ? local : suite === "shapes" ? shapes : complex) {
      const box = await glideTextField(panel);
      await box.fill(text);
      const canvas = await waitFor(page, "a prepared overlay", async () => glideInk(page), Boolean, 15000);
      assert.ok(canvas);
      if (!installed) {
        await canvas.waitForFunction(() => !!window.openbot?.screenAsk);
        await canvas.evaluate(() => {
          const host: Probe = window;
          const now = () => Date.now();
          window.openbot.screenAsk.onAssistantView((view) => {
            const frames = host.drawingUpdates;
            if (!frames || !view.marks.length || frames.at(-1)?.count === view.marks.length) return;
            const update = { count: view.marks.length, received: now(), frame: 0 };
            frames.push(update);
            requestAnimationFrame(() => {
              update.frame = now();
            });
          });
        });
        installed = true;
      }
      await canvas.evaluate(() => {
        const host: Probe = window;
        host.drawingUpdates = [];
      });
      await panel.evaluate(() => {
        const host: Probe = window;
        delete host.responseSample;
      });
      assert.equal(await panel.getByRole("button", { name: "Mute the microphone" }).count(), 0);
      result.attempts++;
      writeReport(name, result);
      await box.press("Enter");
      await panel.waitForFunction(
        () => {
          const host: Probe = window;
          return !!host.responseSample?.settled;
        },
        undefined,
        { timeout: 135000 },
      );
      const sample: EventSample | undefined = await panel.evaluate(async () => {
        const host: Probe = window;
        await new Promise(requestAnimationFrame);
        return host.responseSample;
      });
      assert.ok(sample?.view && sample.settled);
      const view: ScreenAssistantView = sample.view;
      const count: number = view.marks.length;
      const since = (t: number | undefined) => (t === undefined ? null : Math.round((t - sample.start) * 10) / 10);
      let frames: DrawingFrame[] = [];
      if (count) {
        await canvas.waitForFunction(
          (count) => {
            const host: Probe = window;
            const last = host.drawingUpdates?.at(-1);
            return !!last && last.count === count && last.frame > 0;
          },
          count,
          { timeout: 6000 },
        );
        frames = await canvas.evaluate(() => {
          const host: Probe = window;
          return host.drawingUpdates ?? [];
        });
      }
      const words = view.marks
        .map((m) => m.text)
        .join(" ")
        .toLowerCase();
      const valid =
        !view.error &&
        view.marks.some((m) => m.kind === kind) &&
        expected.every((item: string) => words.includes(item.toLowerCase()));
      const row = {
        key,
        valid,
        model: view.model || null,
        receivedMs: since(sample.receipt),
        feedbackFrameMs: since(sample.feedbackFrame),
        settledMs: since(sample.settled),
        firstMarkMs: since(frames.at(0)?.frame),
        frames: frames.map((f) => [f.count, since(f.received), since(f.frame)]),
        kinds: view.marks.map((m) => m.kind),
      };
      result.samples.push(row);
      writeReport(name, result);
      process.stdout.write(`${JSON.stringify(row)}\n`);
      if (suite === "local" || process.argv.includes("--expect-local")) assert.ok(!view.model);
      if (suite === "provider") assert.equal(view.model, target.model);
      if (view.error) throw Error("Glide could not complete a command.");
      await glideWaitForSend(panel);
      await glideClearDrawings(page, panel);
    }
    assert.ok(result.samples.every((row) => "valid" in row && row.valid));
    result.passed = true;
  } finally {
    if (!panel.isClosed()) await panel.close();
  }
} finally {
  process.stdout.write(`${writeReport(name, result)}\n`);
  await client.close();
}
process.exit(0);
