import assert from "node:assert/strict";
import { mkdir, readFile, rm, writeFile } from "node:fs/promises";
import { join, resolve } from "node:path";
import { CHART_THEME_COLORS } from "@openbot/contracts/chat-visual";
import { chromium, type Page } from "playwright-core";
import { CHART_VIEW_DOCUMENT } from "../apps/mobile/src/shared/components/chart-view-document.generated";
import { MOCK_DASHBOARD_ALL_CHARTS } from "../src/renderer/src/preview/mock-dashboard";
import { buildChartViewDocument, CHART_VIEW_MODULE, chartViewModule } from "./build-mobile-chart-view";

const ROOT = resolve(import.meta.dirname, "..");
const OUT = join(ROOT, ".openbot-build", "mobile-chart-view-e2e");
const PHONE_CARD_WIDTH = 334;
const WIDE_CARD_WIDTH = 1400;
const DAILY_ROWS = 164;
const DAILY_EMPTY_ROWS = 63;
const CHART_HEIGHT = 280;
const STILL_FRAMES = 10;
const NARROW_WIDTHS = [1, 10, 40];
const WAIT_MS = 15_000;
const PHONE_HEIGHT = 700;
const SMALL_CHART_HEIGHT = 200;
const HOURS = 24;
const MIN_BAR_WIDTH = 1;
const HOURLY_COLUMNS = ["North", "East", "South", "West"] as const;
const CROWDED_CHARTS = [
  { name: "vertical", options: [], columns: HOURLY_COLUMNS, horizontal: false },
  { name: "horizontal", options: ["horizontal: true"], columns: HOURLY_COLUMNS, horizontal: true },
  { name: "three-series", options: [], columns: HOURLY_COLUMNS.slice(0, 3), horizontal: false },
  {
    name: "combined",
    options: ["marks: bar bar bar bar line"],
    columns: [...HOURLY_COLUMNS, "Average"],
    horizontal: false,
  },
] as const;
const TAP_CHARTS = [
  "line",
  "bar",
  "funnel",
  "waterfall",
  "boxplot",
  "composed",
  "band",
  "candlestick",
  "gap",
  "target",
] as const;
const VISIBLE_TOOLTIP = ".openbot-chart-tooltip.is-visible";
const SCROLLED_TYPES = new Set(["heatmap", "gantt"]);
const STACK_LAST_VALUES = [30, 4, 3, 2, 1.5, 1, 0.7, 0.4, 0.1];
const MESSAGE_SHIM =
  "<script>window.openbotTestMessages=[];window.ReactNativeWebView={postMessage:(message)=>window.openbotTestMessages.push(message)};</script>";

type Scheme = "dark" | "light";

interface ChartViewTestInput {
  source: string;
  filters?: readonly unknown[];
  title: string;
  height: number;
  scheme: Scheme;
  narrow?: boolean;
  scroll?: boolean;
  locale?: string;
  formatLocale?: string;
}

declare global {
  interface Window {
    openbotChartView?: { show: (value: unknown) => void; clear: () => void };
    openbotTestMessages?: string[];
    openbotStillMarkup?: string;
    openbotStillFrames?: number;
  }
}
type ChartResult = { id: string; scheme: Scheme; messages: string[]; width: number; height: number; marks: number };

const checks: { name: string; passed: boolean; detail?: unknown }[] = [];

async function check(name: string, run: () => Promise<unknown> | unknown): Promise<void> {
  try {
    const detail = await run();
    checks.push({ name, passed: true, ...(detail === undefined ? {} : { detail }) });
  } catch (error) {
    checks.push({ name, passed: false, detail: error instanceof Error ? error.message : String(error) });
  }
}

function dailyLineSource(): string {
  const start = Date.UTC(2026, 4, 1);
  const rows = Array.from({ length: DAILY_ROWS }, (_, index) => {
    const day = new Date(start + index * 86_400_000).toISOString().slice(0, 10);
    const second = index < DAILY_EMPTY_ROWS ? "" : String(40 + (index % 9));
    return `${day},${100 + (index % 13)},${second}`;
  });
  return ["type: line", "day,Total,Second", ...rows].join("\n");
}

function chartType(source: string): string {
  return /^type: (.+)$/mu.exec(source)?.[1] ?? "";
}

function hourlySource(options: readonly string[], columns: readonly string[]): string {
  const rows = Array.from({ length: HOURS }, (_, hour) =>
    [`${String(hour).padStart(2, "0")}:00`, ...columns.map((_, slot) => 1 + ((hour * 7 + slot * 13) % 65) / 10)].join(
      ",",
    ),
  );
  return ["type: bar", ...options, `Hour,${columns.join(",")}`, ...rows].join("\n");
}

async function openDocument(page: Page, document: string): Promise<() => Promise<string[]>> {
  await page.setContent(document.replace("<head>", `<head>${MESSAGE_SHIM}`), { waitUntil: "load" });
  await page.waitForFunction(() => "openbotChartView" in window);
  return () => page.evaluate(() => [...(window.openbotTestMessages ?? [])]);
}

async function waitForMessage(page: Page, message: string): Promise<void> {
  await page.waitForFunction((expected) => window.openbotTestMessages?.includes(expected) === true, message, {
    timeout: 15_000,
  });
}

async function showChart(page: Page, input: ChartViewTestInput): Promise<void> {
  await page.evaluate((value) => {
    window.openbotChartView?.show(value);
  }, input);
}

function tapPoint(plot: { x: number; y: number; width: number; height: number }) {
  return { x: plot.x + plot.width * 0.35, y: plot.y + plot.height * 0.4 };
}

async function waitForStillChart(page: Page): Promise<void> {
  await page.waitForFunction(
    (frames) => {
      const markup = globalThis.document.querySelector(".chart-view")?.innerHTML ?? "";
      if (markup !== "" && markup === window.openbotStillMarkup)
        window.openbotStillFrames = (window.openbotStillFrames ?? 0) + 1;
      else {
        window.openbotStillMarkup = markup;
        window.openbotStillFrames = 0;
      }
      return window.openbotStillFrames >= frames;
    },
    STILL_FRAMES,
    { polling: "raf", timeout: WAIT_MS },
  );
}

async function setCardWidth(page: Page, width: string): Promise<void> {
  await page.evaluate((value) => {
    const card = globalThis.document.getElementById("chart");
    if (card) card.style.width = value;
    window.openbotStillMarkup = "";
    window.openbotStillFrames = 0;
  }, width);
  await waitForStillChart(page);
}

async function tooltipInside(page: Page): Promise<boolean> {
  return page
    .waitForFunction(
      (selector) => {
        const tooltip = globalThis.document.querySelector(selector);
        const chart = globalThis.document.getElementById("chart");
        if (!tooltip || !chart) return false;
        const rect = tooltip.getBoundingClientRect();
        return (
          rect.top >= -1 &&
          rect.left >= -1 &&
          rect.right <= globalThis.document.documentElement.clientWidth + 1 &&
          rect.bottom <= chart.getBoundingClientRect().height + 1
        );
      },
      VISIBLE_TOOLTIP,
      { polling: "raf", timeout: WAIT_MS },
    )
    .then(
      () => true,
      () => false,
    );
}

async function stackCornerInsets(page: Page, horizontal: boolean): Promise<number[]> {
  return page.locator("path.openbot-chart-bar").evaluateAll((elements, sideways) => {
    const paths = elements.filter((element) => element instanceof SVGPathElement);
    const shapes = paths.map((path) => {
      const box = path.getBBox();
      return sideways
        ? { path, cross: box.y, size: box.height, end: box.x + box.width }
        : { path, cross: box.x, size: box.width, end: -box.y };
    });
    const center = (shape: (typeof shapes)[number]) => Math.round(shape.cross + shape.size / 2);
    return [...new Set(shapes.map(center))].map((position) => {
      const stack = shapes.filter((shape) => center(shape) === position);
      const end = Math.max(...stack.map((shape) => shape.end)) - 0.4;
      const cross = Math.min(...stack.map((shape) => shape.cross));
      const covers = (offset: number) =>
        stack.some(({ path }) =>
          path.isPointInFill(sideways ? { x: end, y: cross + offset } : { x: cross + offset, y: -end }),
        );
      let inset = 0;
      while (inset < 20 && !covers(inset)) inset += 0.1;
      return Math.round(inset * 10) / 10;
    });
  }, horizontal);
}

async function main(): Promise<void> {
  await rm(OUT, { recursive: true, force: true });
  await mkdir(OUT, { recursive: true });
  const document = await buildChartViewDocument();

  await check("generated module is current", async () => {
    assert.equal(await readFile(CHART_VIEW_MODULE, "utf8"), chartViewModule(document));
    assert.equal(CHART_VIEW_DOCUMENT, document);
    return { bytes: document.length };
  });

  const browser = await chromium.launch({ channel: "chrome", headless: true });
  const results: ChartResult[] = [];
  try {
    for (const scheme of ["dark", "light"] as const) {
      for (const card of MOCK_DASHBOARD_ALL_CHARTS.cards) {
        if (card.body.kind !== "chart") continue;
        const source = card.body.source;
        const page = await browser.newPage({
          viewport: { width: PHONE_CARD_WIDTH, height: CHART_HEIGHT + 40 },
          reducedMotion: "reduce",
        });
        const errors: string[] = [];
        const requests: string[] = [];
        page.on("pageerror", (error) => errors.push(String(error)));
        page.on("console", (message) => {
          if (message.type() === "error") errors.push(message.text());
        });
        page.on("request", (request) => {
          if (!request.url().startsWith("data:") && request.url() !== "about:blank") requests.push(request.url());
        });
        const readMessages = await openDocument(page, document);
        await page.evaluate(
          (color) => {
            globalThis.document.body.style.background = color;
          },
          scheme === "dark" ? "#1c1c1e" : "#ffffff",
        );
        await showChart(page, {
          source,
          title: card.title,
          height: CHART_HEIGHT,
          narrow: false,
          scroll: SCROLLED_TYPES.has(chartType(source)),
          locale: "en",
          formatLocale: "en-US",
          scheme,
        });
        await waitForMessage(page, "shown").catch(() => undefined);
        await waitForStillChart(page).catch(() => undefined);
        const messages = await readMessages();
        const box = await page.locator(".chart-view").boundingBox();
        const marks = await page.locator(".chart-view svg path, .chart-view svg rect, .chart-view svg circle").count();
        await page.screenshot({ path: join(OUT, `${card.id}-${scheme}.png`), fullPage: true });
        results.push({
          id: card.id,
          scheme,
          messages,
          width: Math.round(box?.width ?? 0),
          height: Math.round(box?.height ?? 0),
          marks,
        });
        await check(`${card.id} ${scheme} draws`, () => {
          assert.deepEqual(errors, []);
          assert.deepEqual(requests, []);
          assert.ok(messages.includes("ready"), "the page did not post ready");
          assert.ok(messages.includes("shown"), "the page did not post shown");
          assert.ok((box?.width ?? 0) > 0 && (box?.height ?? 0) > 0, "the chart has no size");
          assert.ok(marks > 0, "the chart drew no marks");
        });
        if (scheme === "dark") {
          await check(`${card.id} draws with no error while its card is very narrow`, async () => {
            for (const width of NARROW_WIDTHS) {
              await setCardWidth(page, `${width}px`);
              assert.deepEqual(errors, [], `width ${width}`);
            }
            await setCardWidth(page, "");
            assert.deepEqual(errors, []);
          });
        }
        if (card.id === "composed") {
          await check(`The ${scheme} chart uses the same colors as HTML replies and reports`, async () => {
            const differences = await page
              .getByRole("figure")
              .first()
              .evaluate((element, theme) => {
                const style = getComputedStyle(element);
                const color = (value: string) => {
                  const probe = globalThis.document.createElement("span").style;
                  probe.color = value;
                  return probe.color;
                };
                return Object.entries(theme).flatMap(([name, expected]) => {
                  const actual = style.getPropertyValue(name).trim();
                  return actual && color(actual) === color(expected) ? [] : [{ name, actual, expected }];
                });
              }, CHART_THEME_COLORS[scheme]);
            assert.deepEqual(differences, []);
          });
          await check(`The ${scheme} legend hides Plan and restores its original value`, async () => {
            const plan = page.getByRole("button", { name: "Plan", exact: true });
            const plot = page.getByRole("img", { name: card.title });
            const readJune = async () => {
              await plot.press("Home");
              const text = await page.locator(VISIBLE_TOOLTIP).innerText();
              await plot.press("Escape");
              return text;
            };
            const original = await readJune();
            assert.match(original, /Plan\s+45/u);
            await plan.press("Enter");
            const orders = await readJune();
            assert.match(orders, /Orders\s+42/u);
            assert.doesNotMatch(orders, /Plan/u);
            await plan.press("Enter");
            assert.equal(await readJune(), original);
          });
        }
        if (chartType(source) === "gantt") {
          await check(`${card.id} ${scheme} changes the time scale and restores it`, async () => {
            const scales = page.getByRole("radiogroup", { name: "Time scale" });
            const week = scales.getByRole("radio", { name: "Week" });
            const day = scales.getByRole("radio", { name: "Day" });
            assert.ok(await week.isChecked());
            await week.press("ArrowLeft");
            assert.ok(await day.isChecked());
            await day.press("ArrowRight");
            assert.ok(await week.isChecked());
          });
        }
        await page.close();
      }
    }

    for (const id of ["waterfall", "forecast", "brush"]) {
      await check(`${id} lets the reader inspect values with the keyboard`, async () => {
        const card = MOCK_DASHBOARD_ALL_CHARTS.cards.find((candidate) => candidate.id === id);
        assert.ok(card && card.body.kind === "chart");
        const page = await browser.newPage({
          viewport: { width: PHONE_CARD_WIDTH, height: PHONE_HEIGHT },
          reducedMotion: "reduce",
        });
        page.setDefaultTimeout(WAIT_MS);
        try {
          await openDocument(page, document);
          await showChart(page, {
            source: card.body.source,
            title: card.title,
            height: CHART_HEIGHT,
            scheme: "light",
            locale: "en",
            formatLocale: "en-US",
          });
          await waitForMessage(page, "shown");
          const plot = page.getByRole("img", { name: card.title });
          const read = async (key: string) => {
            await plot.press(key);
            return page.locator(VISIBLE_TOOLTIP).innerText();
          };
          if (id === "waterfall") {
            await read("Home");
            const sales = await read("ArrowRight");
            assert.match(sales, /Sales/u);
            assert.match(sales, /600/u);
            assert.match(sales, /1,800/u);
            assert.match(await read("End"), /1,150/u);
          } else if (id === "forecast") {
            assert.match(await read("End"), /Forecast/u);
            assert.match(await read("ArrowLeft"), /Forecast/u);
            const friday = await read("ArrowLeft");
            assert.match(friday, /Fri/u);
            assert.doesNotMatch(friday, /Forecast/u);
            await read("ArrowLeft");
            assert.match(await read("ArrowLeft"), /New route/u);
          } else {
            const first = await read("Home");
            await page.getByRole("slider", { name: "Range start" }).press("ArrowRight");
            assert.notEqual(await read("Home"), first);
            await page.getByRole("button", { name: "Show all" }).click();
            assert.equal(await read("Home"), first);
          }
          await plot.press("Escape");
          await page.locator(VISIBLE_TOOLTIP).waitFor({ state: "hidden" });
        } finally {
          await page.close();
        }
      });
    }

    for (const id of ["gap", "target", "bar-profit-loss", "treemap", "sunburst", "violin", "live", "map", "globe"]) {
      await check(`${id} shows its marks and values`, async () => {
        const card = MOCK_DASHBOARD_ALL_CHARTS.cards.find((candidate) => candidate.id === id);
        assert.ok(card && card.body.kind === "chart");
        const page = await browser.newPage({
          viewport: { width: WIDE_CARD_WIDTH, height: PHONE_HEIGHT },
          reducedMotion: "reduce",
        });
        page.setDefaultTimeout(WAIT_MS);
        try {
          await openDocument(page, document);
          await showChart(page, {
            source: card.body.source,
            title: card.title,
            height: CHART_HEIGHT,
            scheme: "light",
            locale: "en",
            formatLocale: "en-US",
          });
          await waitForMessage(page, "shown");
          const plot = page.locator(".openbot-chart-plot");
          const tooltip = page.locator(VISIBLE_TOOLTIP);
          if (id === "treemap") {
            await plot.press("Home");
            assert.match(await tooltip.innerText(), /Share/u);
            await page.getByRole("button", { name: /Marketing/u }).click();
            const names = page.locator(".openbot-chart-treemap-name:visible");
            await page.getByText("$147,000").waitFor();
            assert.ok((await names.allInnerTexts()).includes("Ads"));
            await page.getByRole("button", { name: "All", exact: true }).click();
            await page.getByRole("button", { name: /Engineering/u }).press("Enter");
            await page.getByText("$305,000").waitFor();
            await page.keyboard.press("ArrowRight");
            assert.match(await tooltip.innerText(), /Engineering/u);
            await page.keyboard.press("Escape");
            await page.getByText("$586,100").waitFor();
          } else if (id === "sunburst") {
            const center = (text: string) =>
              page.locator(".openbot-chart-radial-center-value .rolling-number-text").filter({ hasText: text });
            await center("$196K").waitFor({ state: "attached" });
            await plot.press("Home");
            await plot.press("Enter");
            await center("$120K").waitFor({ state: "attached" });
            await page.getByRole("button", { name: "All", exact: true }).click();
            await center("$196K").waitFor({ state: "attached" });
          } else if (id === "violin") {
            await page.locator(".openbot-chart-violin-group").first().waitFor();
            assert.equal(await page.locator(".openbot-chart-violin-group").count(), 3);
            await plot.press("Home");
            const frankfurt = await tooltip.innerText();
            assert.match(frankfurt, /Frankfurt/u);
            assert.match(frankfurt, /Median/u);
            assert.match(frankfurt, /60/u);
          } else if (id === "live") {
            await page.locator(".openbot-chart-live-pulse").waitFor();
            await plot.press("End");
            assert.match(await tooltip.innerText(), /10:29/u);
          } else if (id === "map" || id === "globe") {
            const view = (name: string) => page.getByRole("button", { name, exact: true });
            const germany = page.locator('path[data-country="DE"]');
            await germany.waitFor();
            await plot.press("Home");
            assert.match(await tooltip.innerText(), /United States[\s\S]*48,200[\s\S]*1 \/ 12/u);
            await plot.press("ArrowRight");
            assert.match(await tooltip.innerText(), /Germany[\s\S]*21,400/u);
            assert.equal(await page.locator('circle[data-country="SG"]').count(), id === "map" ? 1 : 0);
            if (id === "globe") {
              await plot.press("End");
              assert.match(await tooltip.innerText(), /Singapore/u);
              const singapore = page.locator('circle[data-country="SG"]');
              assert.equal(await singapore.count(), 1, "A key must turn the globe to the country that it selects");
              const middle = Number(await plot.locator("svg").first().getAttribute("width")) / 2;
              assert.ok(Math.abs(Number(await singapore.getAttribute("cx")) - middle) < 1);
            }
            await view(id === "map" ? "Globe" : "World").click();
            await page.locator(".openbot-chart-world-plot.is-globe").waitFor({
              state: id === "map" ? "visible" : "hidden",
            });
            await germany.waitFor();
            if (id === "map") {
              const australia = page.locator('path[data-country="AU"]');
              assert.equal(await australia.getAttribute("d"), "");
              const radius = Number(await page.locator("circle.openbot-chart-world-sea").last().getAttribute("r"));
              const box = await plot.boundingBox();
              assert.ok(box && radius > 0);
              const from = box.x + box.width / 2 - (radius * Math.PI) / 2;
              await page.mouse.move(from, box.y + box.height / 2);
              await page.mouse.down();
              await page.mouse.move(from + radius * Math.PI, box.y + box.height / 2, { steps: 8 });
              await page.mouse.up();
              assert.notEqual(await australia.getAttribute("d"), "");
              const svg = plot.locator("svg").first();
              const width = Number(await svg.getAttribute("width"));
              await page.setViewportSize({ width: WIDE_CARD_WIDTH - 40, height: PHONE_HEIGHT });
              await plot.locator(`svg[width="${width - 40}"]`).waitFor();
              await page.evaluate(
                () => new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(() => done(null)))),
              );
              assert.notEqual(await australia.getAttribute("d"), "", "A new size must not turn the globe back");
            }
          } else if (id === "gap") {
            await plot.press("Home");
            assert.match(await tooltip.innerText(), /3,000/u);
            await page.getByText("Ahead", { exact: true }).waitFor();
            await page.getByText("Behind", { exact: true }).waitFor();
          } else if (id === "target") {
            await page.locator("path.openbot-chart-bar").first().waitFor();
            assert.equal(await page.locator("path.openbot-chart-bar").count(), 4);
            assert.equal(await plot.locator("line.is-outline").count(), 4);
            await plot.press("Home");
            assert.match(await tooltip.innerText(), /110/u);
          } else {
            await page.locator("path.openbot-chart-bar").first().waitFor();
            const fills = await page
              .locator("path.openbot-chart-bar")
              .evaluateAll((bars) => bars.map((bar) => getComputedStyle(bar).fill));
            assert.equal(new Set(fills).size, 2);
            assert.equal(fills[0], fills[5]);
            assert.equal(fills[2], fills[3]);
            assert.notEqual(fills[0], fills[2]);
          }
        } finally {
          await page.close();
        }
      });
    }

    for (const horizontal of [false, true]) {
      await check(`${horizontal ? "horizontal" : "vertical"} stacks have the same round end`, async () => {
        const page = await browser.newPage({
          viewport: { width: PHONE_HEIGHT, height: PHONE_HEIGHT },
          reducedMotion: "reduce",
        });
        try {
          await openDocument(page, document);
          await showChart(page, {
            source: [
              "type: bar",
              "stacked: true",
              `horizontal: ${horizontal}`,
              "Row,Large,Middle,Last",
              "One series,,55,",
              ...STACK_LAST_VALUES.map((last) => `Last ${last},60,30,${last}`),
            ].join("\n"),
            title: "Round ends",
            height: horizontal ? PHONE_HEIGHT - 100 : CHART_HEIGHT,
            scheme: "light",
          });
          await waitForMessage(page, "shown");
          await waitForStillChart(page);
          const insets = await stackCornerInsets(page, horizontal);
          await page.screenshot({ path: join(OUT, `stack-ends-${horizontal ? "horizontal" : "vertical"}.png`) });
          assert.equal(insets.length, STACK_LAST_VALUES.length + 1);
          assert.ok(Math.min(...insets) > 1, `a stack has a square end: ${insets.join(", ")}`);
          assert.ok(Math.max(...insets) - Math.min(...insets) <= 0.3, `the ends differ: ${insets.join(", ")}`);
          return insets;
        } finally {
          await page.close();
        }
      });
    }

    for (const horizontal of [false, true]) {
      await check(
        `a ${horizontal ? "horizontal" : "vertical"} bar chart with no header draws its first row`,
        async () => {
          const page = await browser.newPage({ viewport: { width: PHONE_CARD_WIDTH, height: CHART_HEIGHT + 40 } });
          try {
            await openDocument(page, document);
            await showChart(page, {
              source: `type: bar\nhorizontal: ${horizontal}\nQuerétaro,4.24\nCancún,3.33\nPachuca,2.89`,
              title: "Rate by city",
              height: CHART_HEIGHT,
              scheme: "dark",
            });
            await waitForMessage(page, "shown");
            await waitForStillChart(page);
            const rows = await page.locator("table tbody tr").allInnerTexts();
            assert.deepEqual(
              rows.map((row) => row.trim().split(/\s+/u)),
              [
                ["Querétaro", "4.24"],
                ["Cancún", "3.33"],
                ["Pachuca", "2.89"],
              ],
            );
            assert.equal(await page.locator("#chart svg path").count(), 3);
          } finally {
            await page.close();
          }
        },
      );
    }

    for (const { name, options, columns, horizontal } of CROWDED_CHARTS) {
      await check(`a crowded ${name} bar chart draws each bar with no overlap`, async () => {
        const height = horizontal ? CHART_HEIGHT : SMALL_CHART_HEIGHT;
        const page = await browser.newPage({ viewport: { width: PHONE_CARD_WIDTH, height: height + 40 } });
        try {
          await openDocument(page, document);
          await showChart(page, {
            source: hourlySource(options, columns),
            title: "Load by hour",
            height,
            scheme: "dark",
          });
          await waitForMessage(page, "shown");
          await waitForStillChart(page);
          await page.screenshot({ path: join(OUT, `crowded-${name}.png`), animations: "disabled" });
          const bars = await page.locator("path.openbot-chart-bar").evaluateAll(
            (paths, sideways) =>
              paths.map((path) => {
                if (!(path instanceof SVGGraphicsElement)) throw new Error("a bar is not an SVG shape");
                const { x, y, width, height } = path.getBBox();
                return sideways ? { start: y, thickness: height } : { start: x, thickness: width };
              }),
            horizontal,
          );
          bars.sort((first, second) => first.start - second.start);
          const thinnest = Math.min(...bars.map((bar) => bar.thickness));
          const overlap = Math.max(
            ...bars.slice(1).map((bar, index) => {
              const previous = bars[index];
              return previous ? previous.start + previous.thickness - bar.start : 0;
            }),
          );
          assert.equal(bars.length, HOURS * (name === "combined" ? columns.length - 1 : columns.length));
          if (!horizontal) assert.ok(thinnest >= MIN_BAR_WIDTH, `the thinnest bar is ${thinnest} px`);
          assert.ok(overlap < 0.01, `two bars overlap by ${overlap} px`);
          return { bars: bars.length, thinnest, overlap };
        } finally {
          await page.close();
        }
      });
    }

    await check("a chart shows a legend only when its series have names", async () => {
      const page = await browser.newPage({ viewport: { width: PHONE_CARD_WIDTH, height: CHART_HEIGHT + 40 } });
      try {
        await openDocument(page, document);
        for (const [header, items] of [
          ["", 0],
          ["day,Open,Closed\n", 2],
        ] as const) {
          await showChart(page, {
            source: `type: bar\n${header}Mon,10,12\nTue,11,15`,
            title: "Tickets",
            height: CHART_HEIGHT,
            scheme: "dark",
          });
          await waitForMessage(page, "shown");
          await waitForStillChart(page);
          assert.equal(await page.locator(".openbot-chart-legend-item").count(), items);
        }
      } finally {
        await page.close();
      }
    });

    await check("an invalid chart posts unavailable", async () => {
      const page = await browser.newPage();
      await openDocument(page, document);
      await showChart(page, { source: "not a chart", title: "Broken", height: CHART_HEIGHT, scheme: "dark" });
      await waitForMessage(page, "unavailable");
      await page.close();
    });

    await check("the chart text follows the locale", async () => {
      const page = await browser.newPage({ viewport: { width: PHONE_CARD_WIDTH, height: CHART_HEIGHT + 40 } });
      await openDocument(page, document);
      const funnel = MOCK_DASHBOARD_ALL_CHARTS.cards.find((card) => card.id === "funnel");
      assert.ok(funnel && funnel.body.kind === "chart");
      for (const [locale, formatLocale, label] of [
        ["cs", "cs-CZ", "Z první fáze"],
        ["de", "de-DE", "Von erster Phase"],
        ["id", "id-ID", "Dari tahap pertama"],
        ["uz", "uz-UZ", "Birinchi bosqichdan"],
      ] as const) {
        await showChart(page, {
          source: funnel.body.source,
          title: funnel.title,
          height: CHART_HEIGHT,
          locale,
          formatLocale,
          scheme: "dark",
        });
        await waitForMessage(page, "shown");
        await page.getByRole("columnheader", { name: label, exact: true }).waitFor({ timeout: WAIT_MS });
        await page.screenshot({ path: join(OUT, `funnel-${locale}.png`) });
        assert.ok((await page.locator(".chart-view").innerText()).includes(label));
      }
      await page.close();
    });

    for (const id of TAP_CHARTS) {
      await check(`${id} keeps its tooltip after a tap`, async () => {
        const card = MOCK_DASHBOARD_ALL_CHARTS.cards.find((candidate) => candidate.id === id);
        assert.ok(card && card.body.kind === "chart");
        const context = await browser.newContext({
          viewport: { width: PHONE_CARD_WIDTH, height: PHONE_HEIGHT },
          hasTouch: true,
          isMobile: true,
        });
        const page = await context.newPage();
        await openDocument(page, document);
        await showChart(page, { source: card.body.source, title: card.title, height: CHART_HEIGHT, scheme: "dark" });
        await waitForMessage(page, "shown");
        await waitForStillChart(page);
        const plot = await page.locator(".openbot-chart-plot").first().boundingBox();
        assert.ok(plot, "the chart has no plot");
        const ticker = page.locator(".openbot-chart-ticker");
        assert.equal(await ticker.count(), 0, "the chart built a date label before the first tap");
        const point = tapPoint(plot);
        await page.touchscreen.tap(point.x, point.y);
        await waitForMessage(page, "pinned");
        const tooltip = page.locator(VISIBLE_TOOLTIP);
        const shown = await tooltip.waitFor({ state: "attached", timeout: WAIT_MS }).then(
          () => true,
          () => false,
        );
        const inside = await tooltipInside(page);
        const date = page.locator(".openbot-chart-x-pill.is-visible .openbot-chart-ticker");
        if (id === "line" || id === "band" || id === "candlestick") {
          await date.waitFor({ timeout: WAIT_MS });
          assert.ok((await date.boundingBox())?.width, "the date label has no width");
        }
        await page.screenshot({ path: join(OUT, `${id}-tap.png`), animations: "disabled" });
        await page.evaluate(() => window.openbotChartView?.clear());
        const cleared = await tooltip.waitFor({ state: "detached", timeout: WAIT_MS }).then(
          () => true,
          () => false,
        );
        assert.equal(await date.count(), 0, "clear did not hide the date label");
        await context.close();
        assert.ok(shown, "the tap did not keep a tooltip");
        assert.ok(inside, "the tooltip is not inside the page");
        assert.ok(cleared, "clear did not hide the tooltip");
      });
    }

    await check("pie shows the tapped slice in its center", async () => {
      const card = MOCK_DASHBOARD_ALL_CHARTS.cards.find((candidate) => candidate.id === "pie");
      assert.ok(card && card.body.kind === "chart");
      const context = await browser.newContext({
        viewport: { width: PHONE_CARD_WIDTH, height: PHONE_HEIGHT },
        hasTouch: true,
        isMobile: true,
      });
      const page = await context.newPage();
      await openDocument(page, document);
      await showChart(page, { source: card.body.source, title: card.title, height: CHART_HEIGHT, scheme: "dark" });
      await waitForMessage(page, "shown");
      await waitForStillChart(page);
      const plot = await page.locator(".openbot-chart-plot").first().boundingBox();
      assert.ok(plot, "the chart has no plot");
      const label = page.locator(".openbot-chart-radial-center-label");
      await label.filter({ hasText: "Total" }).waitFor({ timeout: WAIT_MS });
      await page.touchscreen.tap(
        plot.x + plot.width / 2,
        plot.y + plot.height / 2 - (Math.min(plot.width, plot.height) / 2) * 0.8,
      );
      await waitForMessage(page, "pinned");
      await label.filter({ hasText: "Claude · 52%" }).waitFor({ timeout: WAIT_MS });
      await page.screenshot({ path: join(OUT, "pie-tap.png"), animations: "disabled" });
      assert.equal(await page.locator(VISIBLE_TOOLTIP).count(), 0, "the pie showed a tooltip and the center value");
      await page.evaluate(() => window.openbotChartView?.clear());
      await label.filter({ hasText: "Total" }).waitFor({ timeout: WAIT_MS });
      await context.close();
    });

    await check("donut center shortens large totals and the legend keeps the exact values", async () => {
      const page = await browser.newPage({ viewport: { width: 700, height: CHART_HEIGHT + 40 } });
      await openDocument(page, document);
      const shown = [];
      for (const unit of ["", "unit: USD"]) {
        await showChart(page, {
          source: ["type: pie", unit, "source,Visits", "Search,42310", "Social,26180", "Direct,17900", "Mail,13610"]
            .filter((line) => line !== "")
            .join("\n"),
          title: "Visits",
          height: CHART_HEIGHT,
          locale: "en",
          formatLocale: "en-US",
          scheme: "dark",
        });
        await waitForMessage(page, "shown");
        const center = page.locator(".openbot-chart-radial-center-value .rolling-number-text");
        await center.filter({ hasText: unit === "" ? /^100K$/u : /^\$100K$/u }).waitFor({ timeout: WAIT_MS });
        shown.push(await page.locator(".openbot-chart-radial-body").innerText());
      }
      assert.match(shown[0] ?? "", /42,310/u);
      assert.match(shown[1] ?? "", /\$42,310/u);
      await page.close();
    });

    await check("a long daily line chart draws solid lines and distinct date labels", async () => {
      const page = await browser.newPage({ viewport: { width: WIDE_CARD_WIDTH, height: CHART_HEIGHT + 40 } });
      await openDocument(page, document);
      await showChart(page, {
        source: dailyLineSource(),
        title: "Daily totals",
        height: CHART_HEIGHT,
        locale: "en",
        formatLocale: "en-US",
        scheme: "dark",
      });
      await waitForMessage(page, "shown");
      await waitForStillChart(page);
      await page.evaluate(() =>
        Promise.all(
          (globalThis.document.querySelector(".openbot-chart-marks")?.getAnimations({ subtree: true }) ?? []).map(
            (animation) => animation.finished,
          ),
        ),
      );
      const masked = await page.locator(".openbot-chart-marks[mask]").count();
      const labels = await page
        .locator(".openbot-chart-tick")
        .allInnerTexts()
        .then((texts) => texts.map((text) => text.trim()).filter((text) => /\p{L}/u.test(text)));
      await page.screenshot({ path: join(OUT, "daily-line-wide.png") });
      await page.close();
      assert.equal(masked, 0, "the lines are drawn with a fade mask");
      assert.ok(labels.length >= 2, "the date axis has no labels");
      assert.equal(new Set(labels).size, labels.length, `the date axis repeats a label: ${labels.join(", ")}`);
      return { labels };
    });

    await check("a chart draws only the rows and series that the filters keep", async () => {
      const page = await browser.newPage({ viewport: { width: PHONE_CARD_WIDTH, height: PHONE_HEIGHT } });
      await openDocument(page, document);
      const input = {
        source: "type: bar\nMonth,Income,Costs\n2026-10,1,2\n2026-11,3,4\n2026-12,5,6",
        title: "Sheet",
        height: CHART_HEIGHT,
        scheme: "dark" as const,
      };
      const bars = page.locator("path.openbot-chart-bar");
      await showChart(page, input);
      await waitForMessage(page, "shown");
      await waitForStillChart(page);
      const all = await bars.count();
      const stream = {
        id: "s",
        key: "stream",
        label: "Stream",
        kind: "select",
        options: [
          { value: "Income", label: "Income" },
          { value: "Costs", label: "Costs" },
        ],
      };
      await showChart(page, { ...input, filters: [{ ...stream, value: "Costs" }] });
      await page.waitForFunction(
        (before) => globalThis.document.querySelectorAll("path.openbot-chart-bar").length < before,
        all,
        { timeout: WAIT_MS },
      );
      await waitForStillChart(page);
      const kept = await bars.count();
      await showChart(page, { ...input, filters: [{ id: 1 }] });
      await waitForMessage(page, "unavailable");
      await page.close();
      assert.deepEqual({ all, kept }, { all: 6, kept: 3 });
      return { all, kept };
    });

    await check("a violin with no samples in the chosen month does not show", async () => {
      const page = await browser.newPage({
        viewport: { width: WIDE_CARD_WIDTH, height: PHONE_HEIGHT },
        reducedMotion: "reduce",
      });
      await openDocument(page, document);
      const days = (month: string, cells: (day: number) => string) =>
        Array.from({ length: 6 }, (_, index) => `${month}-0${index + 1},${cells(index)}`);
      const source = [
        "type: line",
        "variant: violin",
        "Day,Oslo,Madrid,Tokyo",
        ...days("2026-11", (day) => `${40 + day},${60 + day},${80 + day}`),
        ...days("2026-12", (day) => `,${62 + day},${84 + day}`),
      ].join("\n");
      const input = { source, title: "Response time", height: CHART_HEIGHT, scheme: "dark" as const };
      const groups = page.locator(".openbot-chart-violin-group");
      const colors = () =>
        page
          .locator(".openbot-chart-violin-body")
          .evaluateAll((bodies) => bodies.map((body) => body.getAttribute("fill")));
      await showChart(page, input);
      await waitForMessage(page, "shown");
      await groups.nth(2).waitFor();
      const all = await colors();
      await showChart(page, {
        ...input,
        filters: [{ id: "month", key: "month", label: "Month", kind: "month", value: "2026-12" }],
      });
      await groups.nth(2).waitFor({ state: "detached", timeout: WAIT_MS });
      assert.equal(await groups.count(), 2);
      assert.deepEqual(await colors(), all.slice(1));
      assert.doesNotMatch(await page.locator(".openbot-chart-plot").innerHTML(), /NaN/u);
      await page.locator(".openbot-chart-plot").press("Home");
      assert.match(await page.locator(VISIBLE_TOOLTIP).innerText(), /Madrid/u);
      await page.close();
    });

    await check("a line chart selects a range only while the mouse button is down", async () => {
      const page = await browser.newPage({ viewport: { width: WIDE_CARD_WIDTH, height: CHART_HEIGHT + 80 } });
      await openDocument(page, document);
      await showChart(page, { source: dailyLineSource(), title: "Daily", height: CHART_HEIGHT, scheme: "dark" });
      await waitForMessage(page, "shown");
      await waitForStillChart(page);
      const plot = await page.locator(".openbot-chart-plot").boundingBox();
      assert.ok(plot);
      const y = plot.y + plot.height / 2;
      const selecting = page.locator(".is-selecting");
      await page.mouse.move(plot.x + plot.width * 0.5, y);
      await page.mouse.down();
      await page.mouse.move(plot.x + plot.width * 0.5, CHART_HEIGHT + 70, { steps: 4 });
      await page.mouse.up();
      await page.mouse.move(plot.x + plot.width * 0.3, y, { steps: 6 });
      await page.mouse.move(plot.x + plot.width * 0.7, y, { steps: 6 });
      const withoutButton = await selecting.count();
      await page.mouse.move(plot.x + plot.width * 0.3, y);
      await page.mouse.down();
      await page.mouse.move(plot.x + plot.width * 0.6, y, { steps: 6 });
      await selecting.first().waitFor({ state: "attached", timeout: WAIT_MS });
      await page.mouse.up();
      const change = await page.locator(VISIBLE_TOOLTIP).innerText();
      assert.match(change, /[+−-][\d.,]+ \([+−-][\d.,]+%\)/u);
      const before = await page.locator(".openbot-chart-tick").allInnerTexts();
      await page.getByRole("button", { name: "Zoom in" }).click();
      await selecting.first().waitFor({ state: "detached", timeout: WAIT_MS });
      await page.getByRole("button", { name: "Show all" }).waitFor();
      assert.notDeepEqual(await page.locator(".openbot-chart-tick").allInnerTexts(), before);
      await page.close();
      assert.equal(withoutButton, 0, "the chart selects a range with no button down");
    });

    await check("a goal shows on a row with no value, and a chat chart names the goal marks", async () => {
      const page = await browser.newPage({ viewport: { width: WIDE_CARD_WIDTH, height: CHART_HEIGHT + 80 } });
      await openDocument(page, document);
      await showChart(page, {
        source: "type: bar\nvariant: target\nMonth,Sales,Goal\nJan,10,12\nFeb,,15\nMar,9,8",
        title: "Sales",
        height: CHART_HEIGHT,
        scheme: "dark",
      });
      await waitForMessage(page, "shown");
      await waitForStillChart(page);
      const shown = {
        bars: await page.locator("path.openbot-chart-bar").count(),
        goals: await page.locator("line.is-outline").count(),
        names: await page.getByText("Goal", { exact: true }).count(),
      };
      await page.close();
      assert.equal(shown.bars, 2);
      assert.equal(shown.goals, 3);
      assert.ok(shown.names > 0);
      return shown;
    });

    for (const horizontal of [false, true]) {
      await check(`no ${horizontal ? "horizontal" : "vertical"} goal mark covers a value`, async () => {
        const page = await browser.newPage({
          viewport: { width: WIDE_CARD_WIDTH, height: CHART_HEIGHT + 80 },
          reducedMotion: "reduce",
        });
        await openDocument(page, document);
        await showChart(page, {
          source: `type: bar\nvariant: target\nhorizontal: ${horizontal}\nlabels: true\nTeam,Closed,Goal\nNorth,128,110\nSouth,94,120\nEast,156,160\nWest,71,90`,
          title: "Deals",
          height: CHART_HEIGHT,
          scheme: "dark",
        });
        await waitForMessage(page, "shown");
        await waitForStillChart(page);
        const boxes = (selector: string) =>
          page.locator(selector).evaluateAll((marks) =>
            marks.map((mark) => {
              const { left, right, top, bottom } = mark.getBoundingClientRect();
              return { left, right, top, bottom };
            }),
          );
        const values = await boxes(".openbot-chart-bar-value");
        const goals = await boxes("line.is-outline");
        await page.close();
        assert.equal(values.length, 4);
        assert.equal(goals.length, 4);
        assert.ok(goals.every((goal) => goal.bottom - goal.top > goal.right - goal.left === horizontal));
        const covered = values.filter((value) =>
          goals.some(
            (goal) =>
              goal.left < value.right && goal.right > value.left && goal.top < value.bottom && goal.bottom > value.top,
          ),
        );
        assert.equal(covered.length, 0, `${covered.length} values are under a goal mark`);
      });
    }

    await check("a narrow treemap cell shows no cut value", async () => {
      const page = await browser.newPage({
        viewport: { width: PHONE_CARD_WIDTH, height: PHONE_HEIGHT },
        reducedMotion: "reduce",
      });
      await openDocument(page, document);
      await showChart(page, {
        source:
          "type: pie\nvariant: treemap\nunit: USD\nDepartment,Cost\nEngineering / Salaries,182000\nEngineering / Cloud,64000\nEngineering / Tools,21000\nMarketing / Ads,92000\nMarketing / Events,31000\nSales / Salaries,74000\nSales / Travel,16000\nOffice / Rent,38000",
        title: "Costs",
        height: CHART_HEIGHT,
        scheme: "dark",
        formatLocale: "en-GB",
      });
      await waitForMessage(page, "shown");
      await waitForStillChart(page);
      const values = await page.locator(".openbot-chart-treemap-value").evaluateAll((marks) =>
        marks.map((mark) => {
          const cell = mark.parentElement;
          const range = globalThis.document.createRange();
          range.selectNodeContents(mark);
          return {
            text: mark.textContent,
            over: range.getBoundingClientRect().right - (cell?.getBoundingClientRect().right ?? 0),
          };
        }),
      );
      await page.close();
      assert.ok(values.length >= 3, `${values.length} values`);
      assert.deepEqual(
        values.filter(({ over }) => over > 0),
        [],
      );
    });

    await check("a scatter chart with a long column name keeps its horizontal numbers", async () => {
      const page = await browser.newPage({ viewport: { width: PHONE_CARD_WIDTH, height: PHONE_HEIGHT } });
      await openDocument(page, document);
      const name = "Average monthly recurring revenue per account";
      await showChart(page, {
        source: `type: scatter\n${name},Score\n10,3\n25,4\n40,9\n55,7\n80,12`,
        title: "Accounts",
        height: CHART_HEIGHT,
        scheme: "dark",
      });
      await waitForMessage(page, "shown");
      await waitForStillChart(page);
      const title = await page.locator(".openbot-chart-scatter-axis-title", { hasText: name }).boundingBox();
      assert.ok(title);
      const ticks = await page
        .locator(".openbot-chart-tick")
        .evaluateAll((labels) =>
          labels.map((label) => label.getBoundingClientRect()).map(({ y, right }) => [y, right]),
        );
      const row = ticks.filter(([y]) => Math.abs((y ?? 0) - title.y) < 4);
      await page.close();
      assert.ok(row.length >= 2, `${row.length} numbers on the horizontal axis`);
      assert.ok(row.every(([, right]) => (right ?? 0) <= title.x));
      return { numbers: row.length };
    });

    await check("a range slider move closes the drag comparison", async () => {
      const card = MOCK_DASHBOARD_ALL_CHARTS.cards.find((candidate) => candidate.id === "brush");
      assert.ok(card && card.body.kind === "chart");
      const page = await browser.newPage({ viewport: { width: WIDE_CARD_WIDTH, height: CHART_HEIGHT + 80 } });
      await openDocument(page, document);
      await showChart(page, { source: card.body.source, title: card.title, height: CHART_HEIGHT, scheme: "dark" });
      await waitForMessage(page, "shown");
      await waitForStillChart(page);
      const plot = await page.locator(".openbot-chart-plot").boundingBox();
      assert.ok(plot);
      const y = plot.y + plot.height / 2;
      await page.mouse.move(plot.x + plot.width * 0.2, y);
      await page.mouse.down();
      await page.mouse.move(plot.x + plot.width * 0.4, y, { steps: 6 });
      await page.mouse.up();
      const zoom = page.getByRole("button", { name: "Zoom in" });
      await zoom.waitFor();
      await page.getByRole("slider", { name: "Range start" }).press("ArrowRight");
      await zoom.waitFor({ state: "detached", timeout: WAIT_MS });
      assert.equal(await page.locator(".is-selecting").count(), 0);
      await page.close();
    });

    await check("the page reports the height of a chart with its legend below", async () => {
      const card = MOCK_DASHBOARD_ALL_CHARTS.cards.find((candidate) => candidate.id === "pie");
      assert.ok(card && card.body.kind === "chart");
      const page = await browser.newPage({ viewport: { width: PHONE_CARD_WIDTH, height: PHONE_HEIGHT } });
      await openDocument(page, document);
      await showChart(page, { source: card.body.source, title: card.title, height: CHART_HEIGHT, scheme: "dark" });
      await waitForMessage(page, "shown");
      await waitForStillChart(page);
      const messages = await page.evaluate(() => [...(window.openbotTestMessages ?? [])]);
      const legendBottom = await page.evaluate(() => {
        const legend = globalThis.document.querySelector(".openbot-chart-radial-legend");
        return legend ? Math.ceil(legend.getBoundingClientRect().bottom) : 0;
      });
      await page.close();
      const reported = Math.max(
        0,
        ...messages.flatMap((message) => {
          const height = /^height:(\d+)$/u.exec(message)?.[1];
          return height ? [Number(height)] : [];
        }),
      );
      assert.ok(legendBottom > CHART_HEIGHT, "the legend is not below the ring");
      assert.ok(reported >= legendBottom, `the page reported ${reported} px; the legend ends at ${legendBottom} px`);
      return { reported, legendBottom };
    });
  } finally {
    await browser.close();
  }

  const failed = checks.filter((item) => !item.passed);
  await writeFile(join(OUT, "report.json"), `${JSON.stringify({ checks, results }, null, 2)}\n`);
  process.stdout.write(
    `${checks.length - failed.length}/${checks.length} checks passed. Report: ${join(OUT, "report.json")}\n`,
  );
  for (const item of failed) process.stderr.write(`FAILED ${item.name}: ${String(item.detail)}\n`);
  if (failed.length > 0) process.exit(1);
}

await main();
