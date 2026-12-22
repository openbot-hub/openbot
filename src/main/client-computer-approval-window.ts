import { localeDirection, type TranslatedLocale } from "@openbot/i18n";
import { BrowserWindow, screen } from "electron";
import type { ClientComputerApproval } from "./client-computer-client";
import { escapeHtml, lockedDataPagePreferences } from "./locked-data-page";

interface ComputerApprovalPrompt {
  title: string;
  locale: TranslatedLocale;
  message: string;
  detail: string;
  buttons: Record<ClientComputerApproval, string>;
  signal: AbortSignal;
}

const ACTIONS = ["deny", "allow", "always"] as const;

function actionUrl(action: ClientComputerApproval): string {
  return `https://openbot.invalid/computer-approval/${action}`;
}

function approvalPage({ title, locale, buttons }: ComputerApprovalPrompt): string {
  const links = ACTIONS.map(
    (action) =>
      `<a href="${actionUrl(action)}" draggable="false" ${action === "deny" ? "autofocus" : ""}>${escapeHtml(buttons[action])}</a>`,
  );
  return `<!doctype html>
<html lang="${escapeHtml(locale)}" dir="${localeDirection(locale)}">
<head>
<meta charset="utf-8">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'; form-action 'none'; base-uri 'none'">
<title>${escapeHtml(title)}</title>
<style>
:root { color-scheme: light dark; font: 14px/1.45 system-ui, sans-serif; }
* { box-sizing: border-box; }
body { margin: 0; height: 100vh; display: flex; flex-direction: column; padding: 16px; gap: 12px; overflow-wrap: anywhere; }
h1 { margin: 0; font-size: 16px; max-height: 30%; overflow: auto; flex: none; }
pre { margin: 0; min-height: 0; flex: 1; padding: 12px; white-space: pre-wrap; overflow: auto; unicode-bidi: plaintext; background: color-mix(in srgb, CanvasText 6%, Canvas); border-radius: 8px; }
footer { display: flex; flex: none; flex-wrap: wrap; justify-content: flex-end; gap: 8px; }
a { max-width: 100%; padding: 7px 12px; background: ButtonFace; color: ButtonText; border: 1px solid ButtonBorder; border-radius: 7px; text-decoration: none; text-align: center; }
a:hover { background: color-mix(in srgb, ButtonText 10%, ButtonFace); }
a:focus-visible { outline: 2px solid CanvasText; outline-offset: 2px; }
</style>
</head>
<body>
<h1></h1>
<pre tabindex="0"></pre>
<footer>${links.join("")}</footer>
</body>
</html>`;
}

const ACCEPT_FIRST_CLICK_ONLY = `{
  let answered = false;
  document.addEventListener("click", (event) => {
    const opensElsewhere = event.ctrlKey || event.metaKey || event.shiftKey || event.altKey;
    if (answered || opensElsewhere) event.preventDefault();
    else answered = event.target.closest("a") !== null;
  }, true);
}`;

async function present(window: BrowserWindow, prompt: ComputerApprovalPrompt): Promise<void> {
  const contents = window.webContents;
  await window.loadURL(`data:text/html;charset=utf-8,${encodeURIComponent(approvalPage(prompt))}`);
  if (window.isDestroyed() || prompt.signal.aborted) return;
  contents.once("did-navigate", () => window.close());
  await contents.executeJavaScriptInIsolatedWorld(1001, [
    {
      code: `document.querySelector("h1").textContent = ${JSON.stringify(prompt.message)};
      document.querySelector("pre").textContent = ${JSON.stringify(prompt.detail)};
      ${ACCEPT_FIRST_CLICK_ONLY}
      document.querySelector("a").focus();`,
    },
  ]);
  if (window.isDestroyed() || prompt.signal.aborted) return;
  window.show();
  window.focus();
}

export async function showComputerApproval(prompt: ComputerApprovalPrompt): Promise<ClientComputerApproval | null> {
  const { signal } = prompt;
  if (signal.aborted) return "deny";
  const area = screen.getDisplayNearestPoint(screen.getCursorScreenPoint()).workArea;
  const width = Math.min(560, area.width);
  const height = Math.min(360, area.height);
  const window = new BrowserWindow({
    title: prompt.title,
    width,
    height,
    x: area.x + Math.floor((area.width - width) / 2),
    y: area.y + Math.floor((area.height - height) / 2),
    show: false,
    alwaysOnTop: true,
    autoHideMenuBar: true,
    resizable: false,
    fullscreenable: false,
    webPreferences: {
      ...lockedDataPagePreferences("openbot-computer-approval"),
      navigateOnDragDrop: false,
    },
  });
  const { promise, resolve } = Promise.withResolvers<ClientComputerApproval | null>();
  const deny = () => resolve("deny");
  try {
    signal.addEventListener("abort", deny, { once: true });
    window.once("closed", deny);
    if (process.platform !== "darwin") window.setMenu(null);
    const contents = window.webContents;
    contents.setWindowOpenHandler(() => ({ action: "deny" }));
    contents.on("will-attach-webview", (event) => event.preventDefault());
    contents.on("will-redirect", (event) => event.preventDefault());
    contents.on("will-navigate", (event) => {
      event.preventDefault();
      if (!event.isMainFrame || event.frame !== contents.mainFrame || !window.isVisible() || signal.aborted) return;
      const answer = ACTIONS.find((action) => event.url === actionUrl(action));
      if (answer) resolve(answer);
    });
    contents.on("before-input-event", (event, input) => {
      if (input.type !== "keyDown" || input.key !== "Escape") return;
      event.preventDefault();
      deny();
    });
    contents.once("render-process-gone", deny);
    void present(window, prompt).catch(() => resolve(null));
    return await promise;
  } finally {
    signal.removeEventListener("abort", deny);
    if (!window.isDestroyed()) window.destroy();
  }
}
