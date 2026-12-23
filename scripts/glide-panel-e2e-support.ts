import { execFileSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { isGlideModel, isGlidePreferences } from "@openbot/contracts/ipc";
import type { Frame, Page } from "playwright-core";
import { waitFor } from "./channel-e2e-support";

type GlideScope = Page | Frame;

const CLEAR = "Clear drawings and reply";

export function glidePanels(page: Page): Page[] {
  return page
    .context()
    .pages()
    .filter((item) => item.url().includes("surface=screen-ask"));
}

export function glideInk(page: Page): Page | undefined {
  return page
    .context()
    .pages()
    .find((item) => item.url().includes("surface=screen-ink"));
}

export async function glideOpenPanel(page: Page): Promise<Page> {
  const panel = await waitFor(
    page,
    "the Glide panel",
    async () => {
      for (const item of glidePanels(page)) if (await glideReady(item)) return item;
      return null;
    },
    (item) => item !== null,
    15_000,
  );
  if (!panel) throw new Error("The Glide panel did not open.");
  return panel;
}

async function glideReady(scope: GlideScope): Promise<boolean> {
  return scope.getByRole("button", { name: "Close Glide", exact: true }).isVisible();
}

async function glideCanClear(scope: GlideScope): Promise<boolean> {
  return scope.getByRole("button", { name: CLEAR, exact: true }).isVisible();
}

async function glideClear(scope: GlideScope): Promise<void> {
  await scope.getByRole("button", { name: CLEAR, exact: true }).click();
}

export async function glideClearDrawings(page: Page, panel: Page): Promise<void> {
  await glideClear(panel);
  await waitFor(
    page,
    "the cleared drawings",
    () => glideCanClear(panel),
    (can) => !can,
  );
}

export async function openTestFrame(
  page: Page,
  options: { name: string; url: string; width: number; height: number },
): Promise<Frame> {
  await page.route(options.url, (route) =>
    route.fulfill({
      contentType: "text/html",
      body: '<!doctype html><html lang="en"><body><div id="root"></div></body></html>',
    }),
  );
  await page.evaluate(async ({ name, url, width, height }) => {
    const frame = document.createElement("iframe");
    frame.name = name;
    frame.width = String(width);
    frame.height = String(height);
    frame.style.cssText = "position:fixed;top:8px;left:8px;z-index:2147483647;border:0";
    const loaded = new Promise<void>((resolve) => {
      frame.onload = () => resolve();
    });
    frame.src = url;
    document.body.append(frame);
    await loaded;
  }, options);
  const frame = page.frame({ name: options.name });
  if (!frame) throw new Error(`The test frame ${options.name} did not open.`);
  return frame;
}

export async function removeTestFrame(page: Page, { name, url }: { name: string; url: string }): Promise<void> {
  await page.locator(`iframe[name="${name}"]`).evaluateAll((frames) => {
    for (const frame of frames) frame.remove();
  });
  await page.unroute(url);
}

export function speechFile(text: string, options: { voice: string; rate?: number }): Buffer {
  const directory = mkdtempSync(join(tmpdir(), "glide-speech-"));
  try {
    const file = join(directory, "speech.wav");
    const rate = options.rate === undefined ? [] : ["-r", String(options.rate)];
    execFileSync("/usr/bin/say", ["-v", options.voice, ...rate, "-o", file, "--data-format=LEI16@16000", text]);
    return readFileSync(file);
  } finally {
    rmSync(directory, { recursive: true, force: true });
  }
}

export async function openTestGlide(page: Page, provider?: string) {
  const { serverId, settings } = await page.evaluate(async () => {
    const server = (await window.openbot.servers.list()).find((item) => item.active);
    if (
      server?.state !== "online" ||
      (server.kind === "remote" && !["localhost", "127.0.0.1", "[::1]"].includes(new URL(server.apiUrl ?? "").hostname))
    )
      throw new Error("Use a local development host.");
    const host = await (await fetch("/src/features/screen-ask/ScreenAskHost.tsx")).text();
    const loadedPreference = host.match(/"(\/src\/features\/screen-ask\/glide-preference\.ts[^"]*)"/)?.[1];
    if (!loadedPreference) throw new Error("The Glide preferences are not loaded.");
    const settings = (await import(loadedPreference)).glidePreferences();
    return { serverId: server.id, settings };
  });
  if (!isGlidePreferences(settings) || settings.screen || settings.input !== "type")
    throw new Error("In Settings > Glide, turn off screen access and choose typing.");
  const models = (await page.evaluate((id) => window.openbot.agent.listModels(id), serverId)).filter(isGlideModel);
  const model = settings.model;
  if (provider && !models.some((option) => option.id === model && option.provider === provider))
    throw new Error("Select the requested provider's model in Settings > Glide.");
  await page.evaluate((serverId) => window.openbot.screenAsk.openMode({ serverId }), serverId);
  return { model, models };
}

export async function glideTextField(scope: GlideScope) {
  const field = scope.getByRole("textbox");
  await field.waitFor({ timeout: 5000 });
  return field;
}

export async function glideWaitForInputBubble(scope: GlideScope) {
  await scope.waitForFunction(
    () => {
      const bar = document.querySelector(".screen-assistant-bar");
      const entry = document.querySelector(".screen-assistant-entry");
      if (!bar || !entry) return false;
      const toolbar = bar.getBoundingClientRect();
      const bubble = entry.getBoundingClientRect();
      return (
        getComputedStyle(entry).opacity === "1" &&
        toolbar.width === bubble.width &&
        toolbar.left === bubble.left &&
        bubble.top === toolbar.bottom + 8 &&
        bubble.height === 36 &&
        bubble.bottom < innerHeight
      );
    },
    undefined,
    { timeout: 3000 },
  );
}

export async function glideWaitForSend(scope: GlideScope) {
  await scope.waitForFunction(
    () => {
      const input = document.querySelector(".screen-assistant-field input");
      return input instanceof HTMLInputElement && input.value === "";
    },
    undefined,
    { timeout: 6000 },
  );
}
