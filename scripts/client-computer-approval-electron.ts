import assert from "node:assert/strict";
import { once } from "node:events";
import { writeFileSync } from "node:fs";
import { type TranslatedLocale, translateFor } from "@openbot/i18n";
import { app, BrowserWindow, screen, shell, type WebContents } from "electron";
import type { ClientComputerApproval } from "../src/main/client-computer-client";
import { electronComputerDevice } from "../src/main/client-computer-device";

const actions = [
  "deny",
  "allow",
  "always",
  "escape",
  "close",
  "abort",
  "reload",
  "enter",
  "allow-then-always",
  "deny-then-allow",
  "control-click-then-allow",
] as const;
const expectedAnswers: Partial<Record<(typeof actions)[number], ClientComputerApproval>> = {
  allow: "allow",
  always: "always",
  "allow-then-always": "allow",
  "control-click-then-allow": "allow",
};
const buttonOrder = ["deny", "allow", "always"] as const;

function ignoreFrameClosedByAnswer(error: unknown) {
  assert.match(String(error), /Render frame was disposed/u);
}

async function clickButton(contents: WebContents, button: ClientComputerApproval, modifiers: "control"[] = []) {
  const point = await contents.executeJavaScript(`(() => {
    const r = document.querySelectorAll("a")[${buttonOrder.indexOf(button)}].getBoundingClientRect();
    return { x: Math.round(r.x + r.width / 2), y: Math.round(r.y + r.height / 2) };
  })()`);
  return () => {
    for (const type of ["mouseDown", "mouseUp"] as const)
      contents.sendInputEvent({ type, ...point, button: "left", clickCount: 1, modifiers });
  };
}

async function check(action: (typeof actions)[number], locale: TranslatedLocale) {
  const t = translateFor(locale);
  const controller = new AbortController();
  const device = electronComputerDevice({
    dialog: { showMessageBox: () => assert.fail("Unexpected native fallback") },
    shell,
    captureScreen: () => assert.fail("Unexpected capture"),
    locale: () => locale,
    translate: () => t,
    attention: () => {},
  });
  const command =
    action === "close"
      ? "echo ok"
      : action === "allow"
        ? "echo ".padEnd(500, "x")
        : 'echo "</pre><a href=x>test</a>"'.padEnd(1500, "x");
  const pending = device.approve(
    {
      agentName: "<img src=x>",
      serverName: "test",
      command: { kind: "run", command, cwd: null, timeoutMs: 1000 },
    },
    controller.signal,
  );
  const [window] = BrowserWindow.getAllWindows();
  assert.ok(window);
  if (!window.isVisible()) await once(window, "show");
  const contents = window.webContents;
  const area = screen.getDisplayMatching(window.getBounds()).workArea;
  const bounds = window.getBounds();
  assert.ok(bounds.x >= area.x && bounds.y >= area.y);
  assert.ok(bounds.x + bounds.width <= area.x + area.width && bounds.y + bounds.height <= area.y + area.height);
  assert.ok(!contents.getURL().includes("xxxxxx"));
  const layout = await contents.executeJavaScript(`(() => {
    const pre = document.querySelector("pre");
    const links = [...document.querySelectorAll("a")];
    pre.scrollTop = pre.scrollHeight;
    return {
      complete: pre.textContent === ${JSON.stringify(t("server.computer.approve.run", { command, folder: "~" }))},
      scrolled: pre.scrollTop > 0,
      width: innerWidth,
      fits: pre.scrollWidth <= pre.clientWidth && document.documentElement.scrollWidth <= innerWidth,
      plain: !document.querySelector("img") && !pre.children.length,
      safeDefault: document.activeElement === links[0],
      visible: links.length === 3 && links.every(link => {
        const r = link.getBoundingClientRect();
        return r.width > 0 && r.height > 0 && r.left >= 0 && r.right <= innerWidth && r.top >= 0 && r.bottom <= innerHeight;
      })
    };
  })()`);
  assert.ok(
    layout.complete && layout.fits && layout.plain && layout.safeDefault && layout.visible,
    JSON.stringify(layout),
  );
  if (command.length === 1500) assert.ok(layout.scrolled);
  if (action === "abort") controller.abort();
  else if (action === "close") window.close();
  else if (action === "reload") contents.reload();
  else if (action === "enter") contents.sendInputEvent({ type: "keyDown", keyCode: "Enter" });
  else if (action === "escape") contents.sendInputEvent({ type: "keyDown", keyCode: "Escape" });
  else if (action === "control-click-then-allow") {
    const controlClick = await clickButton(contents, "allow", ["control"]);
    const click = await clickButton(contents, "allow");
    controlClick();
    click();
  } else if (action === "allow-then-always" || action === "deny-then-allow") {
    const first = await clickButton(contents, action === "allow-then-always" ? "allow" : "deny");
    const second = await clickButton(contents, action === "allow-then-always" ? "always" : "allow");
    first();
    second();
  } else {
    void contents
      .executeJavaScript(`document.querySelectorAll('a')[${buttonOrder.indexOf(action)}].click()`)
      .catch(ignoreFrameClosedByAnswer);
  }
  const answer = await pending;
  assert.equal(answer, expectedAnswers[action] ?? "deny");
  assert.ok(window.isDestroyed());
  return { action, locale, answer, length: command.length, layout };
}

app.on("window-all-closed", () => {});
void app
  .whenReady()
  .then(async () => {
    const results = [];
    for (const action of actions) {
      results.push(await check(action, action === "always" ? "ar" : action === "allow" ? "de" : "en"));
    }
    writeFileSync("report.json", JSON.stringify(results, null, 2));
    process.stdout.write(`Passed ${results.length} computer approval checks.\n`);
    app.exit(0);
  })
  .catch((error: unknown) => {
    process.stderr.write(`${String(error)}\n`);
    app.exit(1);
  });
