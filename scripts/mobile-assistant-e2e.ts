import { execFileSync } from "node:child_process";
import { mkdirSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";

const command = process.argv[2] ?? "";
const height = Number(process.argv[3]);
if (!command || !Number.isInteger(height) || height < 600) {
  throw new Error("Pass the agent-device command for the test emulator and its screen height in pixels.");
}

const output = resolve(import.meta.dirname, "../.openbot-build/mobile-assistant-e2e");
const checks: string[] = [];
const voice = 'role=switch label="Start voice automatically"';
const none = 'label="Change agent, None"';

function device(...args: string[]) {
  execFileSync(command, args, { stdio: ["ignore", "ignore", "inherit"], timeout: 20_000 });
}

function expectVisible(selector: string) {
  device("wait", selector, "8000");
}

function choose(current: string, next: string) {
  device("press", current);
  expectVisible('label="Perf server 0"');
  device("press", `role=radiobutton label="${next}"`);
  const selected = next === "None" ? none : `label="Change agent, ${next}, Perf server 0"`;
  expectVisible(selected);
  return selected;
}

function invokeAssistant() {
  device("swipe", "8", String(height - 6), "418", String(height - 584));
  expectVisible('label="Info for Agent 2"');
}

try {
  expectVisible(none);
  expectVisible('label="Open Android settings, OpenBot is your default assistant."');
  expectVisible(`${voice} enabled=false checked=false`);
  checks.push("The default assistant needs an agent before voice can start.");

  const first = choose(none, "Agent 1");
  expectVisible(`${voice} enabled=true checked=false`);
  device("press", voice);
  expectVisible(`${voice} checked=true`);
  device("press", voice);
  expectVisible(`${voice} checked=false`);
  checks.push("Voice starts off and can be turned on and off.");

  device("press", voice);
  expectVisible(`${voice} checked=true`);
  const second = choose(first, "Agent 2");
  expectVisible(`${voice} enabled=true checked=false`);
  checks.push("A new agent needs a new voice opt-in.");
  choose(second, "None");
  expectVisible(`${voice} enabled=false checked=false`);
  checks.push("Clearing the agent disables voice.");

  choose(none, "Agent 2");
  device("home");
  invokeAssistant();
  checks.push("The system gesture opens the selected chat from Home.");
  device("back");
  expectVisible('label="Open servers"');
  invokeAssistant();
  checks.push("The same gesture opens the selected chat from the agent list.");
} finally {
  mkdirSync(output, { recursive: true });
  writeFileSync(resolve(output, "report.json"), JSON.stringify({ checks }, null, 2));
}
