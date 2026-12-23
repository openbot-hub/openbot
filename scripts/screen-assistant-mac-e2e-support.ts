import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import type { Interface } from "node:readline";
import type { Writable } from "node:stream";
import { imageSizeFromBytes } from "@openbot/contracts/image-size";
import type { ScreenInkMark } from "@openbot/contracts/ipc";
import { isDynamicRecord, isValueArray } from "@openbot/contracts/runtime-values";
import { translateFor } from "@openbot/i18n";
import { redactSecrets } from "@openbot/logging";
import { Effect } from "effect";
import type { Point, Rectangle } from "electron";
import { ModelCatalog } from "../src/backend/agent/model-catalog";
import { ProfileClients } from "../src/backend/agent/profile-clients";
import { startToolless, stopToolless } from "../src/backend/agent/profile-generation";
import { formattedScreenAnswer } from "../src/backend/agent/screen-answer-format";
import {
  screenAssistantModel,
  screenAssistantPrompt,
  withAssistantImage,
} from "../src/backend/agent/screen-assistant-model";
import { WarmGenerations } from "../src/backend/agent/warm-generations";
import type { AgentClient } from "../src/backend/agent-client";
import { CodexAppServerClient } from "../src/backend/app-server-client";
import { ClaudeAgentClient } from "../src/backend/claude-client";
import { resolveClaudeCli, resolveCodexCli } from "../src/backend/cli";
import { parseAnswerLine } from "../src/main/cua-driver-structured-text";
import { ScreenAssistant } from "../src/main/screen-assistant";
import type { ScreenAssistantDesktop } from "../src/main/screen-assistant-desktop";
import { assistantPlan, needsAssistantConfirmation, plainClick } from "../src/main/screen-assistant-plan";

type Provider = "codex" | "claude";
interface Receiver {
  sampleImage: string;
  input: Interface;
  commands: Writable;
}
const run = Effect.runPromise;
const TEST_MODELS: Readonly<Partial<Record<string, string>>> = {
  codex: "gpt-6.1-terra",
  claude: "claude-haiku-5-5",
};
const elapsed = (start: number) => Math.round(performance.now() - start);

async function layOut({ input, commands }: Receiver, seed: number) {
  const ready = Promise.withResolvers<void>();
  const onLine = (line: string) => {
    if (line === `ready ${seed}`) ready.resolve();
  };
  input.on("line", onLine);
  const timeout = setTimeout(() => ready.reject(new Error("Missing test frame.")), 6000);
  try {
    commands.write(`${seed}\n`);
    await ready.promise;
  } finally {
    clearTimeout(timeout);
    input.off("line", onLine);
  }
}

async function testClient(provider: Provider): Promise<{ version: string; create: () => AgentClient }> {
  if (provider === "codex") {
    const codex = await run(resolveCodexCli());
    return { version: codex.version, create: () => new CodexAppServerClient(codex.executable, 60000) };
  }
  const claude = await run(resolveClaudeCli());
  const state = join(process.cwd(), ".openbot-build", "screen-assistant", "provider-state");
  return {
    version: claude.version,
    create: () =>
      new ClaudeAgentClient(claude, undefined, undefined, 60000, undefined, undefined, undefined, undefined, state),
  };
}

export async function modelClients(provider: Provider) {
  const { version, create } = await testClient(provider);
  process.stdout.write(`${JSON.stringify({ cli: { [provider]: version } })}\n`);
  const owner = create();
  const model = await listedAssistantModel(owner);
  const clients = new WarmGenerations({
    profileClients: new ProfileClients(),
    createClient: (requested) => {
      assert.equal(requested, provider);
      return create();
    },
    ownerFor: (requested) => (requested === provider ? owner : null),
  });
  return { clients, model };
}

export async function listedAssistantModel(client: AgentClient) {
  const catalog = new ModelCatalog({
    client: () => client,
    isSignedOut: () => false,
    requestTimeoutMs: 60000,
    recordProviderError: () => {},
    startSettingsChanged: () => Effect.void,
  });
  await run(startToolless(client));
  try {
    const { models } = await run(catalog.read(client, {}, 60000));
    const wanted = TEST_MODELS[client.provider];
    const model = screenAssistantModel({ provider: client.provider, ...(wanted && { model: wanted }) }, models);
    assert.ok(model, "The provider does not list a supported Glide model.");
    return model;
  } finally {
    await run(stopToolless(client));
  }
}

export async function testForm({
  input,
  commands,
  desktop,
  display,
  sampleImage,
  provider,
  button,
  field,
}: Receiver & {
  desktop: ScreenAssistantDesktop;
  display: Rectangle;
  button: Point;
  field: Point;
  provider: Provider;
}) {
  const { width, height } = display;
  const request =
    "Show the stock, then enter the name of the city with the most units in the City field. Leave the text there.";
  const capture = async () => {
    const snapshot = Promise.withResolvers<string>();
    const next = (line: string) => {
      if (line.startsWith("capture ")) snapshot.resolve(line);
    };
    const timer = setTimeout(() => snapshot.reject(new Error("No form capture.")), 6000);
    input.on("line", next);
    try {
      commands.write("capture\n");
      const [, status, city] = (await snapshot.promise).split(" ");
      assert.ok(status && city);
      return { status, city };
    } finally {
      input.off("line", next);
      clearTimeout(timer);
    }
  };
  assert.equal((await capture()).status, "hidden");
  const { clients, model } = await modelClients(provider);
  const decisions: { mode: string; ms: number; inputs: string[]; status: string }[] = [];
  let status = "hidden";
  let stage = "initial";
  const finished = Promise.withResolvers<void>();
  const assistant = new ScreenAssistant({
    desktop,
    sharing: () => true,
    translate: translateFor("en"),
    surface: { display, panel: () => null, cursor: () => ({ x: display.x + 2, y: display.y + 2 }) },
    capture: () =>
      Effect.promise(async () => {
        status = (await capture()).status;
        const bgra = readFileSync(`${sampleImage}.rgbx`);
        assert.equal(bgra.length, width * height * 4);
        return { bgra, width, height };
      }),
    encode: () => {
      const jpeg = readFileSync(sampleImage);
      const size = imageSizeFromBytes(jpeg);
      assert.ok(size);
      return { jpeg: jpeg.toString("base64"), size };
    },
    step: (prompt, image) =>
      Effect.gen(function* () {
        stage = "image";
        assert.ok(image && decisions.length < 5);
        const size = imageSizeFromBytes(Buffer.from(image, "base64"));
        assert.ok(size);
        const began = performance.now();
        stage = "model";
        const answer = yield* withAssistantImage(image, (paths) =>
          formattedScreenAnswer(provider, (schema) =>
            clients.generate(
              provider,
              model,
              redactSecrets(screenAssistantPrompt(provider, prompt)),
              undefined,
              paths,
              schema,
              "screen",
            ),
          ),
        );
        const text = redactSecrets(answer);
        const plan = assistantPlan(text, size);
        stage = "decision";
        assert.ok(plan && !plan.edits && !plan.marks?.length && !plan.repeat);
        stage = "confirmation";
        assert.ok(!needsAssistantConfirmation(plan, request));
        const inputs = plan.actions ?? [];
        decisions.push({ mode: plan.mode, ms: elapsed(began), inputs: inputs.map((action) => action.kind), status });
        for (const action of inputs) {
          stage = "input";
          if (action.kind === "type") {
            assert.ok(status === "empty" && ["Lyon", "Oslo", "Bern"].includes(action.text));
            continue;
          }
          assert.ok(action.kind === "click" && plainClick(action));
          stage = "target";
          const target = status === "hidden" ? button : field;
          assert.ok(Math.abs((action.x * width) / 1000 - target.x) < (target === field ? 165 : 78));
          assert.ok(Math.abs((action.y * height) / 1000 - target.y) < 16);
        }
        stage = "driver";
        return { model: model.id, text };
      }),
    preview: () => {},
    publish: (view) => {
      if (view.error) finished.reject(new Error(view.error));
      if (!view.busy) finished.resolve();
    },
    dispose: () => {},
  });
  const start = performance.now();
  try {
    assistant.command({ kind: "say", text: request });
    await finished.promise;
    const ms = elapsed(start);
    const result = await capture();
    const correct = decisions.some((item) => item.status === "empty") && result.status === "correct";
    return { model: model.id, request, ms, decisions, expected: result.city, correct };
  } catch (error) {
    process.stderr.write(`${JSON.stringify({ stage, status, decisions })}\n`);
    throw error;
  } finally {
    await run(assistant.stop());
    assistant.close();
    await run(clients.dispose());
  }
}

interface LocalTiming {
  event: string;
  ms: number;
  completedMs?: number;
  previewMs?: number;
}

export async function testLocal({
  desktop,
  input,
  display,
  cursor,
  button,
  navigationOnly,
}: {
  desktop: ScreenAssistantDesktop;
  input: Interface;
  display: Rectangle;
  cursor: Point;
  button: Point;
  navigationOnly: boolean;
}) {
  const rows: LocalTiming[] = [];
  const commands = [
    ["Point at the Search button.", "point"],
    ["Draw an ellipse around the Search button on the overlay. Do not click.", "ellipse"],
    ["Put a blue box around the Search button on the screen.", "box"],
    ["Click the Search button.", "click"],
    ["Click Preview, then click Search.", "buttons"],
    ["Press Tab twice, then Shift+Tab, then Right and Page Down.", "navigation"],
    ["Next tab.", "next"],
    ["Previous tab.", "previous"],
    ["Zoom in.", "in"],
    ["Zoom out.", "out"],
    ["Reset zoom.", "reset"],
    ["Undo.", "undo"],
    ["Scroll down.", "scroll"],
    ["Scroll up.", "scrollUp"],
    ["Scroll right.", "scrollRight"],
    ["Scroll left.", "scrollLeft"],
  ] as const;
  const nearButton = (spot: Point) =>
    (Math.abs(spot.x - button.x) * display.width) / 1000 < 5 &&
    (Math.abs(spot.y - button.y) * display.height) / 1000 < 5;
  let start = 0;
  const navigation = ["tab", "tab", "backtab", "right", "pagedown"];
  const buttons = ["pressed 1", "click"];
  let sequence: string[] = [];
  let mark: ScreenInkMark | undefined;
  let reading: LocalTiming;
  let done: ReturnType<typeof Promise.withResolvers<void>>;
  let delivered: ReturnType<typeof Promise.withResolvers<void>>;
  const assistant = new ScreenAssistant({
    desktop,
    surface: { display, panel: () => null, cursor: () => cursor },
    sharing: () => true,
    translate: translateFor("en"),
    capture: () => Effect.fail(new Error("Unexpected request for a model image.")),
    encode: () => assert.fail("Unexpected encode."),
    step: () => Effect.fail(new Error("Unexpected decision.")),
    preview: (spot) => {
      if (spot && reading.event === "click" && nearButton(spot)) reading.previewMs = elapsed(start);
    },
    publish: (view) => {
      if (view.error)
        return done.reject(new Error(`Local command ${rows.length + 1} (${reading.event}). ${view.error}`));
      if (view.busy) return;
      mark = view.marks.at(-1);
      if (reading.event === "ellipse" || reading.event === "box") {
        reading.ms = elapsed(start);
        delivered.resolve();
      } else if (reading.event === "point" && view.marks.some((m) => m.kind === "pointer" && nearButton(m))) {
        reading.ms = elapsed(start);
        delivered.resolve();
      }
      done.resolve();
    },
    dispose: () => {},
  });
  const observe = (line: string) => {
    if (line === "unexpected") return delivered.reject(new Error("Unexpected shortcut."));
    if (navigation.includes(line) || line === "pressed 1" || (reading.event === "buttons" && line === "click")) {
      const expected = reading.event === "buttons" ? buttons : navigation;
      if ((reading.event !== "buttons" && reading.event !== "navigation") || line !== expected[sequence.length])
        return delivered.reject(new Error(`Unexpected ${reading.event} input at step ${sequence.length + 1}.`));
      sequence.push(line);
      if (sequence.length === expected.length) {
        reading.ms = elapsed(start);
        delivered.resolve();
      }
      return;
    }
    if (line !== reading.event || reading.ms > 0) return;
    reading.ms = elapsed(start);
    delivered.resolve();
  };
  input.on("line", observe);
  try {
    const trials = navigationOnly ? commands.filter(([, event]) => event === "navigation") : commands;
    for (let i = 0; i < 21; i++) {
      for (const [text, event] of trials) {
        reading = { event, ms: 0 };
        sequence = [];
        done = Promise.withResolvers<void>();
        delivered = Promise.withResolvers<void>();
        const timeout = setTimeout(
          () => delivered.reject(new Error(`No receiver event for ${event} in trial ${i}`)),
          6000,
        );
        try {
          start = performance.now();
          assistant.command({ kind: "say", text });
          await Promise.all([done.promise, delivered.promise]);
          if (event === "navigation") assert.deepEqual(sequence, navigation);
          if (event === "buttons") assert.deepEqual(sequence, buttons);
          if (event === "ellipse" || event === "box") {
            assert.ok(mark && mark.kind === event && mark.x2 && mark.y2);
            assert.ok(mark.x < button.x && mark.x2 > button.x && mark.y < button.y && mark.y2 > button.y);
            assert.ok(nearButton({ x: (mark.x + mark.x2) / 2, y: (mark.y + mark.y2) / 2 }));
            if (event === "box") assert.equal(mark.color, "#63b8ff");
          }
          if (event === "click") assert.ok(reading.previewMs !== undefined && reading.previewMs <= reading.ms);
          reading.completedMs = elapsed(start);
          rows.push(reading);
        } finally {
          clearTimeout(timeout);
        }
      }
    }
    return rows;
  } finally {
    input.off("line", observe);
    await run(assistant.stop());
  }
}

function offeredButtons(prompt: string) {
  const part = prompt.split("\n").at(-1);
  if (!part) return;
  const state = parseAnswerLine(part);
  if (!isDynamicRecord(state) || !isValueArray(state.buttons)) return;
  return state.buttons.map((item, index) => {
    assert.ok(
      isDynamicRecord(item) && item.id === index + 1 && typeof item.x === "number" && typeof item.y === "number",
    );
    return { x: item.x, y: item.y };
  });
}

interface ClickSequence {
  layout: number;
  native: boolean;
  model: string;
  requests: number;
  decisions: number;
  modelMs?: number;
  elapsedMs: number;
  hits: number[];
  timesMs: number[];
  previewsMs: number[];
  captures?: number;
  rejected?: "response" | "confirmation" | "position";
  numbered?: number;
  selected?: number[];
}

export async function testQueue(
  receiver: Receiver & {
    width: number;
    height: number;
    desktop: ScreenAssistantDesktop;
    display: Rectangle;
    single: boolean;
    selectNative?: (enabled: boolean) => void;
  },
) {
  const { desktop, input, sampleImage, width, height, single } = receiver;
  const provider = process.argv.includes("--live-terra")
    ? "codex"
    : process.argv.includes("--live-haiku")
      ? "claude"
      : null;
  const live = provider ? await modelClients(provider) : null;
  const model = live?.model;
  const labels = ["Atlas", "Birch", "Coral", "Dune", "Elm", "Frost", "Grove", "Hill", "Iris"];
  const rows: ClickSequence[] = [];
  try {
    const trials = single ? 8 : receiver.selectNative ? 12 : 5;
    for (let trial = 0; trial < trials; trial++) {
      const seed = receiver.selectNative ? Math.floor(trial / 2) : trial;
      const native = !receiver.selectNative || ((seed + trial) % 2 === 0) === (provider !== "claude");
      receiver.selectNative?.(native);
      await layOut(receiver, seed);
      const jpeg = readFileSync(sampleImage);
      const size = imageSizeFromBytes(jpeg);
      assert.ok(size);
      const order = single ? [seed] : labels.map((_, index) => index);
      const request = single
        ? ["Click", labels[seed]].join(" ")
        : seed % 2 === 0
          ? "Click Atlas, then Birch, Coral, Dune, Elm, Frost, Grove, Hill and Iris."
          : "Click all nine buttons in alphabetical order.";
      const messages =
        !single && (seed === 2 || seed === 4) ? labels.map((label) => ["Click", label].join(" ")) : [request];
      const buttons = order.map((index) => {
        const slot = (index * 5 + seed * 2) % labels.length;
        return { x: 105 + 183 * (slot % 3), y: height - 48 - 82 * Math.floor(slot / 3) };
      });
      const actions = buttons.map(({ x, y }) => ({
        kind: "click",
        x: Math.round((x * size.width) / width),
        y: Math.round((y * size.height) / height),
      }));
      const pixels = single ? readFileSync(`${sampleImage}.rgbx`) : null;
      if (pixels) assert.equal(pixels.length, width * height * 4);
      const row: ClickSequence = {
        layout: seed,
        native,
        model: model?.id ?? "fixture",
        requests: messages.length,
        decisions: 0,
        elapsedMs: 0,
        hits: [],
        timesMs: [],
        previewsMs: [],
      };
      const delivered = Promise.withResolvers<void>();
      const finished = Promise.withResolvers<void>();
      const assistant = new ScreenAssistant({
        desktop,
        surface: {
          display: receiver.display,
          panel: () => null,
          cursor: () => assert.fail("Unexpected cursor read."),
        },
        sharing: () => true,
        translate: translateFor("en"),
        observe: () => single && native,
        capture: () => {
          row.captures = (row.captures ?? 0) + 1;
          return Effect.succeed(
            pixels ? { width, height, bgra: new Uint8Array(pixels) } : { width: 1, height: 1, bgra: new Uint8Array(4) },
          );
        },
        encode: (frame) => {
          if (pixels) assert.ok(pixels.equals(frame.bgra));
          return { size, jpeg: jpeg.toString("base64") };
        },
        step: (prompt, image) => {
          row.decisions++;
          assert.equal(row.decisions, 1);
          const offered = offeredButtons(prompt);
          assert.equal(offered?.length ?? 0, native && !single ? buttons.length : 0);
          if (offered) row.numbered = offered.length;
          if (!live || !model || !provider) {
            const clicks = offered?.map((_, index) => {
              const goal = actions[index];
              assert.ok(goal);
              return (
                offered.findIndex((point) => Math.abs(point.x - goal.x) <= 6 && Math.abs(point.y - goal.y) <= 6) + 1
              );
            });
            if (clicks) row.selected = clicks;
            return Effect.succeed({
              model: "fixture",
              text: JSON.stringify({
                mode: "done",
                ...(clicks ? { clicks } : { actions }),
                summary: single ? "Select one item." : "Select nine items.",
              }),
            });
          }
          const called = performance.now();
          return withAssistantImage(image, (paths) =>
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
          ).pipe(
            Effect.map((text) => {
              row.modelMs = elapsed(called);
              const reply = parseAnswerLine(redactSecrets(text));
              if (isValueArray(reply?.clicks) && reply.clicks.every((item) => typeof item === "number"))
                row.selected = reply.clicks;
              const plan = assistantPlan(redactSecrets(text), size, buttons.length, offered);
              if (!plan?.actions) row.rejected = "response";
              else if (needsAssistantConfirmation(plan, request)) row.rejected = "confirmation";
              else
                for (const [index, action] of plan.actions.entries()) {
                  const goal = buttons[index];
                  if (
                    !goal ||
                    action.kind !== "click" ||
                    Math.abs((action.x * width) / 1000 - goal.x) >= 70 ||
                    Math.abs((action.y * height) / 1000 - goal.y) >= 13
                  )
                    row.rejected = "position";
                }
              assert.equal(row.rejected, undefined);
              return { model: model.id, text };
            }),
          );
        },
        preview: (preview) => {
          if (preview) {
            const goal = buttons[row.previewsMs.length];
            if (
              goal &&
              Math.abs((preview.x * width) / 1000 - goal.x) < 70 &&
              Math.abs((preview.y * height) / 1000 - goal.y) < 13
            ) {
              row.previewsMs.push(elapsed(start));
            }
          }
        },
        publish: (view) => {
          if (view.error) finished.reject(new Error(view.error));
          if (!view.busy) finished.resolve();
        },
        dispose: () => {},
      });
      const start = performance.now();
      const observe = (line: string) => {
        if (!line.startsWith("pressed ")) return;
        row.hits.push(Number(line.slice(8)));
        row.timesMs.push(elapsed(start));
        if (row.hits.length === order.length) delivered.resolve();
      };
      input.on("line", observe);
      const expiry = setTimeout(() => delivered.reject(new Error("Missing test click.")), live ? 75000 : 20000);
      try {
        for (const text of messages) assistant.command({ kind: "say", text });
        await Promise.all([finished.promise, delivered.promise]);
        row.elapsedMs = elapsed(start);
        assert.deepEqual(row.hits, order);
        if (native && !single) assert.equal(row.selected?.length, order.length);
        assert.equal(row.previewsMs.length, order.length);
        assert.ok(row.previewsMs.every((time, index) => time <= (row.timesMs[index] ?? -1)));
        rows.push(row);
      } catch (error) {
        process.stdout.write(`${JSON.stringify({ failedTrial: seed, completed: rows, trial: row })}\n`);
        if (single && row.rejected && !row.hits.length) {
          row.elapsedMs = elapsed(start);
          rows.push(row);
          continue;
        }
        if (!single) await run(assistant.stop());
        throw error;
      } finally {
        clearTimeout(expiry);
        input.off("line", observe);
        if (single) await run(assistant.stop());
      }
    }
  } finally {
    if (live) await run(live.clients.dispose());
  }
  return rows;
}
