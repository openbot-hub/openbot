import { Effect, Option, Schema } from "effect";
import { app, type Session, type WebContents, WebContentsView } from "electron";
import { browserCall, browserFailure, browserSync } from "./browser-effects";

const PAGE_PRINT_MARKER = "openbot:page-print\n";
const PAGE_COPY_MAX_LENGTH = 9_000_000;
const PAGE_LOAD_TIMEOUT_MS = 10_000;
const PDF_TIMEOUT_MS = 30_000;
const LETTER_COUNTRIES = new Set(["US", "CA", "MX", "CL", "CO", "CR", "GT", "PA", "PH", "PR", "SV", "VE"]);

export const PRINT_PRESS_MS = 2 * 60_000;
export const PRINT_NOTICE_KEEP_MS = 5_000;

export interface PrintPress {
  readonly at: number;
  readonly origin: string | null;
  used: boolean;
}

const PrintedPageCopy = Schema.Struct({ url: Schema.String, title: Schema.String, html: Schema.String });
export type PrintedPageCopy = typeof PrintedPageCopy.Type;

const decodePageCopy = Schema.decodeUnknownOption(Schema.fromJsonString(PrintedPageCopy));

export function readPagePrint(message: string): { copy: PrintedPageCopy | null } | null {
  if (!message.startsWith(PAGE_PRINT_MARKER)) return null;
  if (message.length > PAGE_COPY_MAX_LENGTH) return { copy: null };
  return { copy: Option.getOrNull(decodePageCopy(message.slice(PAGE_PRINT_MARKER.length))) };
}

async function serveCopy(contents: WebContents, html: string): Promise<void> {
  const { debugger: devtools } = contents;
  let served = false;
  await contents.loadURL("about:blank");
  devtools.attach("1.3");
  devtools.on("message", (_event, method, params) => {
    if (method !== "Fetch.requestPaused" || contents.isDestroyed()) return;
    const { requestId } = params;
    const answer = served
      ? devtools.sendCommand("Fetch.continueRequest", { requestId })
      : devtools.sendCommand("Fetch.fulfillRequest", {
          requestId,
          responseCode: 200,
          responseHeaders: [
            { name: "Content-Type", value: "text/html; charset=utf-8" },
            { name: "Cache-Control", value: "no-store" },
          ],
          body: Buffer.from(html).toString("base64"),
        });
    served = true;
    void answer.catch(() => undefined);
  });
  await Promise.all([
    devtools.sendCommand("Network.enable"),
    devtools.sendCommand("Network.setBypassServiceWorker", { bypass: true }),
    devtools.sendCommand("Fetch.enable", { patterns: [{ urlPattern: "*", resourceType: "Document" }] }),
  ]);
}

export const printedPagePdf = Effect.fn("BrowserPrintedPage.pdf")(function* (
  session: Session,
  copy: PrintedPageCopy,
  onPage: (contents: WebContents) => void,
) {
  return yield* Effect.acquireUseRelease(
    browserSync(
      () =>
        new WebContentsView({
          webPreferences: { session, sandbox: true, contextIsolation: true, nodeIntegration: false, javascript: false },
        }),
    ),
    ({ webContents: contents }) =>
      Effect.gen(function* () {
        onPage(contents);
        contents.setAudioMuted(true);
        contents.setWindowOpenHandler(() => ({ action: "deny" }));
        yield* browserCall(() => serveCopy(contents, copy.html));
        const loaded = browserCall(() => contents.loadURL(copy.url));
        yield* loaded.pipe(Effect.timeoutOption(PAGE_LOAD_TIMEOUT_MS));
        return yield* browserCall(() =>
          contents.printToPDF({
            preferCSSPageSize: true,
            pageSize: LETTER_COUNTRIES.has(app.getLocaleCountryCode()) ? "Letter" : "A4",
          }),
        );
      }),
    ({ webContents: contents }) =>
      Effect.sync(() => {
        if (!contents.isDestroyed()) contents.close();
      }),
  ).pipe(Effect.timeout(PDF_TIMEOUT_MS), Effect.mapError(browserFailure));
});
