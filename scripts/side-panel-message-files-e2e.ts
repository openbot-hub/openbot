import assert from "node:assert/strict";
import { mkdirSync, rmSync, writeFileSync } from "node:fs";
import { homedir } from "node:os";
import { join, resolve } from "node:path";
import { translateFor } from "@openbot/i18n";
import { ChannelClient, connectChannelE2e, waitFor, writeReport } from "./channel-e2e-support";

const NAME = "side-panel-message-files-e2e";
const OUT = resolve(import.meta.dirname, `../.openbot-build/${NAME}`);
const UI_WAIT_MS = 10_000;
const english = translateFor("en");

interface Report {
  directChat: string[];
  buttonBeforeFiles?: string;
  expanded?: string[];
  opened: string[];
  thread: string[];
  draftHasFiles?: boolean;
  channel: string[];
  pageErrors: string[];
  screenshots: string[];
  passed: boolean;
}

const report: Report = {
  directChat: [],
  opened: [],
  thread: [],
  channel: [],
  pageErrors: [],
  screenshots: [],
  passed: false,
};
const session = await connectChannelE2e(NAME);
const { page } = session;
page.on("pageerror", (error) => report.pageErrors.push(error.stack ?? error.message));
const client = new ChannelClient(page);
const id = crypto.randomUUID().slice(0, 8);
const channelName = `E2E panel ${id.slice(0, 4)}`;
const workspaceName = `e2e-panel-workspace-${id}.md`;
const sharedName = `e2e-panel-shared-${id}.md`;
const folderName = `e2e-panel-folder-${id}`;
const missingName = `e2e-panel-missing-${id}.md`;
const olderNames = [1, 2, 3].map((number) => `e2e-panel-older-${number}-${id}.md`);
const codeText = `e2e-panel-code-${id}/9x16`;
const workspaceText = `Workspace text ${id}`;
const sharedText = `Shared text ${id}`;
const innerName = `inner-${id}.md`;
const sharedFile = join(homedir(), "OpenBot", "Shared", sharedName);
const ownFiles = [sharedFile];
let removeThread: () => Promise<void> = async () => undefined;
mkdirSync(OUT, { recursive: true });

const literal = (text: string) => text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
const conversation = () => page.getByRole("main", { name: english("conversation.view.label") });
const files = () => page.getByRole("region", { name: english("conversation.sidePanel.messageFiles"), exact: true });
const preview = () => page.getByRole("complementary", { name: english("preview.panel.label"), exact: true });
const launcher = () => page.getByRole("navigation", { name: english("conversation.sidePanel.launcher"), exact: true });
const workspaceLabel = english("chat.file.openWorkspace", { name: workspaceName });
const missingLabel = english("chat.file.openWorkspace", { name: missingName });
const sharedLabel = english("chat.file.openShared", { name: sharedName });
const folderLabel = english("chat.file.openWorkspaceFolder", { name: folderName });

async function shot(label: string): Promise<void> {
  const path = resolve(OUT, `${label}.png`);
  await page.screenshot({ path });
  report.screenshots.push(path);
}

async function openChat(name: string): Promise<void> {
  await page
    .getByRole("navigation", { name: english("sidebar.nav.label") })
    .getByRole("button", { name: new RegExp(`^${literal(name)}[,.]`) })
    .first()
    .click();
  await conversation().getByRole("heading", { level: 1, name }).waitFor({ timeout: UI_WAIT_MS });
}

async function showLauncher(): Promise<void> {
  const open = conversation().getByRole("button", { name: english("conversation.sidePanel.open"), exact: true });
  const tabs = conversation().locator(".side-panel-tab-close");
  await launcher().or(open).or(tabs).first().waitFor({ timeout: UI_WAIT_MS });
  if (await open.count()) await open.first().click();
  await launcher().or(tabs).first().waitFor({ timeout: UI_WAIT_MS });
  for (let count = await tabs.count(); count > 0; count -= 1) {
    await tabs.last().click({ timeout: UI_WAIT_MS });
    await waitFor(
      page,
      "the side panel tab to close",
      () => tabs.count(),
      (left) => left < count,
      UI_WAIT_MS,
    );
  }
  await launcher().waitFor({ timeout: UI_WAIT_MS });
}

async function ownLabels(expected: string): Promise<string[]> {
  await files().getByRole("button", { name: expected, exact: true }).waitFor({ timeout: UI_WAIT_MS });
  const labels = await files()
    .getByRole("button")
    .evaluateAll((buttons) => buttons.map((button) => button.getAttribute("aria-label") ?? ""));
  return labels.filter((label) => label.includes(id));
}

async function openListed(label: string, text: string): Promise<void> {
  await files().getByRole("button", { name: label, exact: true }).click({ timeout: UI_WAIT_MS });
  await preview().getByText(text).first().waitFor({ timeout: UI_WAIT_MS });
  report.opened.push(label);
}

try {
  const [agent] = await client.agents();
  assert.ok(agent, "This check needs one visible agent.");
  const workspaceFile = join(agent.workspacePath, workspaceName);
  const folder = join(agent.workspacePath, folderName);
  ownFiles.push(workspaceFile, folder);
  mkdirSync(join(homedir(), "OpenBot", "Shared"), { recursive: true });
  mkdirSync(folder, { recursive: true });
  writeFileSync(sharedFile, `# ${sharedText}\n`);
  writeFileSync(workspaceFile, `# ${workspaceText}\n`);
  writeFileSync(join(folder, innerName), "# Inner\n");

  await openChat(agent.name);
  await client.sendToAgent(
    agent.id,
    [
      "Reply with the single word ready. Do not use tools.",
      `[spec](${workspaceName}) [again](${workspaceName}) [shared](~/OpenBot/Shared/${sharedName})`,
      `[folder](${folderName}/) [gone](${missingName}) \`${codeText}\``,
      olderNames.map((name) => `[older](${name})`).join(" "),
    ].join("\n"),
  );
  await conversation().getByRole("button", { name: workspaceLabel, exact: true }).first().waitFor();
  await showLauncher();
  report.directChat = await ownLabels(workspaceLabel);
  await shot("direct-chat");
  assert.deepEqual(report.directChat, [workspaceLabel, sharedLabel, folderLabel, missingLabel]);

  const launcherButtons = await launcher()
    .getByRole("button")
    .evaluateAll((buttons) =>
      buttons.map((button) => button.getAttribute("aria-label") ?? button.textContent?.trim() ?? ""),
    );
  const openFiles = english("conversation.sidePanel.openPane", { name: english("conversation.sidePanel.pane.files") });
  report.buttonBeforeFiles = launcherButtons[launcherButtons.indexOf(workspaceLabel) - 1] ?? "";
  assert.equal(report.buttonBeforeFiles, openFiles, "The list comes directly after the Files button.");

  await files().locator("[aria-expanded=false]").click();
  report.expanded = await ownLabels(english("chat.file.openWorkspace", { name: olderNames[2] ?? "" }));
  await shot("expanded");
  assert.equal(report.expanded.length, report.directChat.length + olderNames.length, "All files show.");
  await files().locator("[aria-expanded=true]").click();
  assert.deepEqual(await ownLabels(workspaceLabel), report.directChat);

  await openListed(workspaceLabel, workspaceText);
  await showLauncher();
  await openListed(sharedLabel, sharedText);
  await showLauncher();
  await files().getByRole("button", { name: folderLabel, exact: true }).click();
  await page.getByText(innerName).first().waitFor({ timeout: UI_WAIT_MS });
  report.opened.push(folderLabel);
  await shot("folder");
  await showLauncher();
  await files().getByRole("button", { name: missingLabel, exact: true }).click();
  await page.getByRole("alert").filter({ hasText: missingName }).first().waitFor({ timeout: UI_WAIT_MS });
  await shot("missing");

  const agentId = agent.id;
  const listTasks = async () =>
    (await page.evaluate((owner) => window.openbot.agent.listTasks(owner), agentId)).tasks.map((task) => task.id);
  const known = new Set(await listTasks());
  await page
    .getByRole("button", { name: english("conversation.threads.new"), exact: true })
    .first()
    .click();
  const threadComposer = page.getByRole("textbox", {
    name: english("conversation.threads.view.newPlaceholder", { name: agent.name }),
  });
  await threadComposer.waitFor({ timeout: UI_WAIT_MS });
  await showLauncher();
  report.draftHasFiles = await files().isVisible();
  await threadComposer.fill(`Reply with the single word ready. Do not use tools. [spec](${workspaceName})`);
  await threadComposer.press("Enter");
  const taskId = await waitFor(
    page,
    "the thread to start",
    async () => (await listTasks()).find((task) => !known.has(task)),
    (task) => task !== undefined,
  );
  assert.ok(taskId);
  removeThread = async () => {
    const task = { agentId, taskId };
    await page.evaluate((input) => window.openbot.agent.stopTask(input), task).catch(() => undefined);
    await waitFor(
      page,
      "the thread to be deleted",
      async () => {
        await page.evaluate((input) => window.openbot.agent.deleteTask(input), task).catch(() => undefined);
        return listTasks();
      },
      (tasks) => !tasks.includes(taskId),
      UI_WAIT_MS,
    );
  };
  await showLauncher();
  report.thread = await ownLabels(workspaceLabel);
  await shot("thread");
  assert.equal(report.draftHasFiles, false, "A new thread has no files.");
  assert.deepEqual(report.thread, [workspaceLabel]);
  await openListed(workspaceLabel, workspaceText);

  const channel = await client.create(channelName, [agent.id], agent.id);
  await openChat(channelName);
  await client.send(
    channel.id,
    `Reply with the single word ready. Do not use tools. [spec](${workspaceName}) [shared](~/OpenBot/Shared/${sharedName})`,
    agent.id,
  );
  await showLauncher();
  report.channel = await ownLabels(sharedLabel);
  await shot("channel");
  assert.deepEqual(report.channel, [sharedLabel]);
  await openListed(sharedLabel, sharedText);

  assert.deepEqual(report.pageErrors, []);
  report.passed = true;
} catch (error) {
  await shot("failure").catch(() => undefined);
  throw error;
} finally {
  await removeThread().catch((error: unknown) => report.pageErrors.push(String(error)));
  await client.cleanup();
  for (const path of ownFiles) rmSync(path, { recursive: true, force: true });
  writeReport(NAME, report);
  await session.close();
}
