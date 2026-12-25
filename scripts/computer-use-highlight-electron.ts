import { createInterface } from "node:readline";
import { app, screen } from "electron";
import { createComputerUseHighlightWindow } from "../src/main/main-window";

void app.whenReady().then(() => {
  const overlay = createComputerUseHighlightWindow(screen.getPrimaryDisplay().bounds);
  createInterface({ input: process.stdin }).on("line", (command) => {
    if (command === "show") overlay.showInactive();
    else overlay.hide();
    process.stdout.write(`${command} ${overlay.isVisible()}\n`);
  });
  process.stdout.write("ready\n");
});
