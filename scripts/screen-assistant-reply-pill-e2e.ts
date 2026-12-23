import assert from "node:assert/strict";
import { mkdirSync } from "node:fs";
import { resolve } from "node:path";
import type { ScreenAssistantView } from "@openbot/contracts/ipc";
import { connectChannelE2e, writeReport } from "./channel-e2e-support";
import { openTestFrame, removeTestFrame } from "./glide-panel-e2e-support";

interface ReplyStage {
  show: (view: ScreenAssistantView) => void;
  step: (count: number) => void;
  boxes: () => {
    reply: Box | null;
    pill: Box | null;
    text: string;
    opacity: number;
    lines: string[];
    rows: number[];
    size: number;
  };
  cursor: () => number;
}

interface Box {
  x: number;
  y: number;
  width: number;
  height: number;
}

declare global {
  interface Window {
    replyStage: ReplyStage;
  }
}

const name = "screen-assistant-reply-pill";
const screen = { width: 900, height: 420 };
const toolbar = { x: 282, y: 0, width: 336, height: 48 };
const workArea = { x: 0, y: 0, ...screen };
const pictures = process.argv.includes("--pictures");
const checks: string[] = [];
const failures: string[] = [];
let passed = false;
const client = await connectChannelE2e(name);
const { page } = client;
const surface = {
  name: "glide-reply-test",
  url: new URL("/glide-reply-test?surface=screen-ink", page.url()).href,
};
const out = resolve(`.openbot-build/${name}`);
mkdirSync(out, { recursive: true });
page.on("pageerror", (error) => failures.push(error.message));

const long =
  "Your calendar has three meetings today. The design review starts at 10:00, the call with the supplier is at 13:30, and the weekly summary is at 16:00. You have free time between 11:00 and 13:00.";

const list = [
  "Nora: the new logo is ready to view",
  "Peter: moved the call to Monday",
  "Garden club: they need two more chairs",
  "Open one?",
];
const crowded = `${long} The room of the design review changed to the second floor. Two people did not answer the invitation yet.`;

function view(text: string | null, change: Partial<ScreenAssistantView> = {}, color: string | null = null) {
  const value: ScreenAssistantView = {
    busy: false,
    title: "",
    model: "test",
    error: null,
    reply: text === null ? null : { text, color, size: 18 },
    confirmation: null,
    marks: [],
    ...(text !== null && { replyLayout: { panel: toolbar, workArea } }),
    ...change,
  };
  return value;
}

try {
  const open = async (options: { theme: "dark" | "light"; reduced: boolean }) => {
    await page.emulateMedia({ reducedMotion: options.reduced ? "reduce" : "no-preference" });
    await removeTestFrame(page, surface);
    const frame = await openTestFrame(page, { ...surface, ...screen });
    await frame.evaluate(
      async ({ theme, toolbar }) => {
        let now = 1000;
        let queue: FrameRequestCallback[] = [];
        performance.now = () => now;
        window.requestAnimationFrame = (callback) => queue.push(callback);
        window.cancelAnimationFrame = () => {
          queue = [];
        };
        let present: (view: ScreenAssistantView) => void = () => {};
        const api = window.parent.openbot;
        window.openbot = {
          ...api,
          screenAsk: {
            ...api.screenAsk,
            takeInk: () => new Promise(() => {}),
            onAssistantView: (listener) => {
              present = listener;
              return () => {};
            },
          },
        };
        const entry = "/src/helper.tsx";
        await import(entry);
        document.documentElement.dataset.openbotColorScheme = theme;
        document.documentElement.style.background = theme === "dark" ? "#46566e" : "#c3cfdf";
        const pill = document.createElement("div");
        pill.style.cssText = `position:fixed;left:${toolbar.x + toolbar.width / 2 - 88}px;top:10px;width:176px;height:36px;border-radius:18px;background:var(--openbot-bg-frame);box-shadow:0 0 0 1px var(--openbot-dialog-ring)`;
        document.body.prepend(pill);
        const box = (selector: string) => {
          const element = document.querySelector(selector);
          if (!element?.checkVisibility()) return null;
          const { x, y, width, height } = element.getBoundingClientRect();
          return { x, y, width, height };
        };
        window.replyStage = {
          show: (view) => present(view),
          step: (count) => {
            for (let index = 0; index < count; index++) {
              now += 1000 / 60;
              const due = queue;
              queue = [];
              for (const callback of due) callback(now);
            }
          },
          cursor: () => {
            const cursor = document.querySelector(".computer-use-agent-cursor");
            return cursor ? Number(getComputedStyle(cursor).opacity) : 0;
          },
          boxes: () => {
            const reply = document.querySelector(".screen-ink-reply");
            return {
              reply: box(".screen-ink-reply"),
              pill: box(".screen-ink-pill-shape"),
              text: reply?.textContent ?? "",
              opacity: reply ? Number(getComputedStyle(reply).opacity) : 0,
              lines: [...(reply?.children ?? [])].map((line) => line.textContent ?? ""),
              rows: [...(reply?.children ?? [])].map((line) =>
                Math.round(line.getBoundingClientRect().height / Number.parseFloat(getComputedStyle(line).lineHeight)),
              ),
              size: reply ? Number.parseFloat(getComputedStyle(reply).fontSize) : 0,
            };
          },
        };
        await document.fonts.ready;
      },
      { ...options, toolbar },
    );
    await frame.waitForFunction(() => document.querySelector(".screen-ink") !== null);
    const settle = () => frame.evaluate(() => new Promise<void>((done) => setTimeout(done, 40)));
    const picture = async (file: string) => {
      if (pictures) await page.locator('iframe[name="glide-reply-test"]').screenshot({ path: resolve(out, file) });
    };
    return {
      boxes: () => frame.evaluate(() => window.replyStage.boxes()),
      picture,
      cursor: (shown: boolean) =>
        frame.waitForFunction((shown) => window.replyStage.cursor() === (shown ? 1 : 0), shown, {
          timeout: 5_000,
          polling: 50,
        }),
      cursorNow: () => frame.evaluate(() => window.replyStage.cursor()),
      show: async (next: ScreenAssistantView) => {
        await frame.evaluate((next) => window.replyStage.show(next), next);
        await settle();
      },
      film: async (label: string, frames = 40, every = 3) => {
        for (let index = 0; index < frames; index += every) {
          await picture(`${label}-${String(index).padStart(2, "0")}.png`);
          await frame.evaluate((every) => window.replyStage.step(every), every);
        }
        await settle();
        await frame.evaluate(() => window.replyStage.step(120));
        await settle();
        await picture(`${label}-end.png`);
      },
      step: (count: number) => frame.evaluate((count) => window.replyStage.step(count), count),
    };
  };
  type Stage = Awaited<ReturnType<typeof open>>;
  const readable = async (stage: Stage, text: string, panel: Box = toolbar) => {
    const { reply, pill, text: shown, opacity } = await stage.boxes();
    assert.ok(reply && pill);
    assert.equal(shown, text);
    assert.equal(opacity, 1);
    assert.ok(reply.y >= panel.y + panel.height, "The reply must not cover the toolbar.");
    assert.ok(reply.x >= 0 && reply.x + reply.width <= screen.width && reply.y + reply.height <= screen.height);
    for (const side of ["x", "y", "width", "height"] as const)
      assert.ok(Math.abs(reply[side] - pill[side]) < 1, `The pill must fit the reply (${side}).`);
  };

  const stage = await open({ theme: "dark", reduced: false });
  await stage.show(view("Done. The page is open."));
  assert.equal((await stage.boxes()).opacity, 0);
  await stage.film("open");
  await readable(stage, "Done. The page is open.");
  checks.push("A short reply grows out of the toolbar and fits its text.");
  await stage.show(view(long));
  await stage.film("grow");
  await readable(stage, long);
  checks.push("A longer reply resizes the open pill.");
  await stage.show(view(list.join("\n")));
  await stage.step(120);
  const listed = await stage.boxes();
  assert.deepEqual(listed.lines, list);
  assert.deepEqual(listed.rows, [1, 1, 1, 1]);
  assert.equal(listed.size, 18);
  await stage.picture("list.png");
  await stage.show(
    view(crowded, {
      replyLayout: { panel: toolbar, workArea },
      reply: { text: crowded, color: null, size: 18, position: { kind: "near", x: 150, y: 260, x2: 300, y2: 980 } },
    }),
  );
  await stage.step(120);
  const beside = await stage.boxes();
  assert.ok(beside.size >= 14, `The text must stay readable (${beside.size} px).`);
  assert.ok(beside.lines.length > 3);
  checks.push("Each item of a list has its own row, and long text beside an item stays readable.");
  await stage.show(view("Undone.", { busy: true }));
  await stage.film("shrink");
  await readable(stage, "Undone.");
  await stage.show(view(null, { busy: true }));
  assert.equal((await stage.boxes()).text, "Undone.");
  await stage.film("close", 18, 2);
  assert.equal((await stage.boxes()).reply, null);
  checks.push("The reply goes back into the toolbar and leaves nothing behind.");
  await stage.show(view("First answer."));
  await stage.step(120);
  await stage.show(view(null));
  await stage.step(4);
  await stage.show(view("Second answer."));
  await stage.step(120);
  await readable(stage, "Second answer.");
  checks.push("A new reply during the close opens the pill again.");
  const typing = { ...toolbar, height: 100 };
  await stage.show(view("Second answer.", { replyLayout: { panel: typing, workArea } }));
  await stage.step(120);
  await readable(stage, "Second answer.", typing);
  const card = { ...toolbar, height: 180 };
  await stage.show(view("Second answer.", { replyLayout: { panel: card, workArea } }));
  await stage.step(120);
  await readable(stage, "Second answer.", card);
  checks.push("The reply moves below the text field and the confirmation.");
  await stage.show(view(null));
  await stage.step(60);
  await stage.show(view(null));
  assert.equal((await stage.boxes()).reply, null);
  await stage.show(
    view("This is the total.", {
      reply: {
        text: "This is the total.",
        color: null,
        size: 18,
        position: { kind: "near", x: 100, y: 600, x2: 200, y2: 700 },
      },
    }),
  );
  const near = await stage.boxes();
  assert.ok(near.reply && near.reply.y > 200 && !near.pill && near.opacity === 1);
  await stage.picture("near.png");
  checks.push("A reply about an item stays beside the item.");
  await stage.show(view("Back under the toolbar."));
  await stage.step(120);
  await readable(stage, "Back under the toolbar.");
  await stage.show(view("Tinted.", {}, "#ffd400"));
  await stage.step(120);
  await stage.picture("tinted.png");

  const target = (x: number, y: number) =>
    view(null, { busy: true, marks: [{ id: "target", kind: "pointer", x, y, text: "Glide" }] });
  await stage.show(target(300, 500));
  await stage.picture("cursor-click.png");
  await stage.cursor(true);
  await stage.show(target(600, 700));
  await stage.cursor(true);
  await stage.picture("cursor.png");
  await stage.show(view(null, { busy: true }));
  assert.equal(await stage.cursorNow(), 1);
  await stage.cursor(false);
  await stage.show(target(300, 500));
  await stage.cursor(true);
  await stage.show(view(null));
  await stage.cursor(false);
  checks.push("The Glide cursor stays for a moment after a click, and goes away when the work ends.");

  const calm = await open({ theme: "light", reduced: true });
  await calm.show(view("With Reduce Motion, the reply shows at once."));
  await readable(calm, "With Reduce Motion, the reply shows at once.");
  await calm.picture("light.png");
  await calm.show(view(null));
  assert.equal((await calm.boxes()).reply, null);
  checks.push("With Reduce Motion, the reply opens and closes at once.");
  assert.deepEqual(failures, []);
  passed = true;
} finally {
  await removeTestFrame(page, surface);
  await page.emulateMedia({ reducedMotion: null });
  writeReport(name, { passed, checks, failures });
  await client.close();
}
