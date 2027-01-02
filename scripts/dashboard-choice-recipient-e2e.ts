import assert from "node:assert/strict";
import { mkdir, writeFile } from "node:fs/promises";
import { resolve } from "node:path";
import { chromium } from "playwright-core";
import { dockStoryOptions } from "./browser-fixture";

const OUT = resolve(import.meta.dirname, "../.openbot-build/dashboard-choice-recipient-e2e");
const { storybook, browserExecutable } = dockStoryOptions();
const report: { passed: boolean; checks: string[] } = { passed: false, checks: [] };
const browser = await chromium.launch(
  browserExecutable ? { executablePath: resolve(browserExecutable) } : { channel: "chrome" },
);
try {
  const page = await browser.newPage({ viewport: { width: 1100, height: 820 }, reducedMotion: "reduce" });
  await page.goto(`${storybook}/iframe.html?id=features-dashboard--in-the-app&viewMode=story`);
  const dashboard = page.getByRole("article", { name: "Needs you", exact: true });
  const action = dashboard.getByRole("button", { name: "Give 14 days", exact: true });
  await action.waitFor();

  const owner = await page.evaluate(async () => {
    const dashboard = await window.openbot.storage.getDashboardPage({ pageId: "needs-you" }, "local");
    const agent = (await window.openbot.agent.listAgents()).find((entry) => entry.id === dashboard?.agentId);
    if (!agent) throw new Error("The dashboard fixture needs an owner.");
    return {
      id: agent.id,
      name: agent.name,
      provider: agent.provider,
      model: agent.model,
      effort: agent.reasoningEffort,
    };
  });
  const ask = page.getByRole("button", { name: `Ask ${owner.name}`, exact: true });
  const picker = dashboard.getByRole("button", { name: /^Agent model:/u });
  await ask.click();
  await picker.waitFor();
  const initialModel = await picker.getAttribute("aria-label");
  report.checks.push("An ordinary question permits model selection.");

  const recipient = dashboard.getByText(`Request to ${owner.name}`, { exact: true });
  await action.click();
  await recipient.waitFor();
  await picker.waitFor({ state: "hidden" });
  report.checks.push("A native choice shows its actual recipient instead of a model selector.");

  await action.click();
  await picker.waitFor();
  assert.equal(await picker.getAttribute("aria-label"), initialModel);
  assert.equal(await recipient.count(), 0);
  report.checks.push("Cancel the choice to restore the normal model selector.");

  await action.click();
  await recipient.waitFor();
  const reason = "Confirm the due date before you send the message.";
  await dashboard.getByRole("textbox", { name: `Request to ${owner.name}`, exact: true }).fill(reason);
  await dashboard.getByRole("button", { name: "Send", exact: true }).click();
  await page.waitForFunction(
    async ({ id, reason }) => {
      const chat = await window.openbot.agent.readConversation(id);
      return chat.messages.some((message) => message.author === "user" && message.text.includes(reason));
    },
    { id: owner.id, reason },
  );
  const delivered = await page.evaluate(
    async ({ id, reason }) => {
      const agents = await window.openbot.agent.listAgents();
      const matches = await Promise.all(
        agents.map(async (agent) => {
          const chat = await window.openbot.agent.readConversation(agent.id);
          return chat.messages
            .filter((message) => message.author === "user" && message.text.includes(reason))
            .map((message) => ({ agentId: agent.id, text: message.text }));
        }),
      );
      const agent = agents.find((agent) => agent.id === id);
      return {
        messages: matches.flat(),
        provider: agent?.provider,
        model: agent?.model,
        effort: agent?.reasoningEffort,
      };
    },
    { id: owner.id, reason },
  );
  assert.equal(delivered.messages.length, 1);
  assert.equal(delivered.messages[0]?.agentId, owner.id);
  assert.match(delivered.messages[0]?.text ?? "", /Choice: Give 14 days \(action approve-inv-2081\)/u);
  assert.ok(delivered.messages[0]?.text.includes(reason));
  assert.equal(delivered.provider, owner.provider);
  assert.equal(delivered.model, owner.model);
  assert.equal(delivered.effort, owner.effort);
  report.checks.push("Send the original choice and comment once to the page owner without changing model settings.");
  report.passed = true;
} finally {
  await browser.close();
  await mkdir(OUT, { recursive: true });
  await writeFile(resolve(OUT, "report.json"), `${JSON.stringify(report, null, 2)}\n`);
}
