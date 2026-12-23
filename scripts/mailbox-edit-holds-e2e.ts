import assert from "node:assert/strict";
import { mkdirSync, writeFileSync } from "node:fs";
import { mkdtemp, rm } from "node:fs/promises";
import { type Runtime, Session } from "node:inspector/promises";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { runCauseEffect } from "../src/backend/effect-boundary";
import { MailboxStore } from "../src/backend/mailbox-store";
import { OpenBotDatabase } from "../src/backend/openbot-database";

const OUT = resolve(import.meta.dirname, "../.openbot-build/mailbox-edit-holds-e2e");
const AGENT = "agent-a";
const REMOVED_AGENT = "agent-b";
const SAVED_EDITS = 200;
const INSPECTED_NAME = "inspectedMailbox";

interface Report {
  savedEdits: number;
  holdsAfterSavedEdits: number;
  holdsAfterAgentRemoval: number;
  agentsHeldByOpenEdit: string[];
  passed: boolean;
}

interface PropertiesWithPrivate extends Runtime.GetPropertiesReturnType {
  privateProperties?: Runtime.PropertyDescriptor[];
}

async function queue(mailbox: MailboxStore, agentId: string, text: string): Promise<string> {
  const receipt = await runCauseEffect(
    mailbox.enqueue({ sender: { kind: "user" }, recipientAgentIds: [agentId], text }),
  );
  const [delivery] = receipt.deliveries;
  assert.ok(delivery);
  return delivery.id;
}

async function editHoldCount(session: Session, mailbox: MailboxStore): Promise<number> {
  Reflect.set(globalThis, INSPECTED_NAME, mailbox);
  try {
    const { result: store } = await session.post("Runtime.evaluate", { expression: INSPECTED_NAME });
    assert.ok(store.objectId);
    const properties: PropertiesWithPrivate = await session.post("Runtime.getProperties", {
      objectId: store.objectId,
      ownProperties: true,
    });
    const holds = properties.privateProperties?.find((property) => property.name === "#editHolds")?.value;
    assert.ok(holds?.objectId, "The mailbox has no #editHolds field.");
    const { result: size } = await session.post("Runtime.callFunctionOn", {
      objectId: holds.objectId,
      functionDeclaration: "function () { return this.size; }",
      returnByValue: true,
    });
    return Number(size.value);
  } finally {
    Reflect.deleteProperty(globalThis, INSPECTED_NAME);
  }
}

async function main(): Promise<void> {
  const root = await mkdtemp(join(tmpdir(), "openbot-mailbox-edit-holds-"));
  const session = new Session();
  session.connect();
  const database = new OpenBotDatabase(join(root, "data"));
  try {
    await runCauseEffect(database.initialize());
    const mailbox = new MailboxStore(join(root, "data"), join(root, "transfers"), database);
    await runCauseEffect(mailbox.initialize());

    for (let index = 0; index < SAVED_EDITS; index += 1) {
      const delivery = await queue(mailbox, AGENT, `message ${index}`);
      mailbox.beginQueueEdit(AGENT, delivery, `edit-${index}`);
      await runCauseEffect(mailbox.updateQueuedMessage(AGENT, delivery, `edited ${index}`, [], [], `edit-${index}`));
    }
    const holdsAfterSavedEdits = await editHoldCount(session, mailbox);

    const removed = await queue(mailbox, REMOVED_AGENT, "message of a removed agent");
    mailbox.beginQueueEdit(REMOVED_AGENT, removed, "edit-removed");
    const open = await queue(mailbox, AGENT, "open edit");
    mailbox.beginQueueEdit(AGENT, open, "edit-open");
    await runCauseEffect(mailbox.deleteAgentData(REMOVED_AGENT));
    const last = await queue(mailbox, AGENT, "last edit");
    mailbox.beginQueueEdit(AGENT, last, "edit-last");
    const holdsAfterAgentRemoval = await editHoldCount(session, mailbox);
    mailbox.finishQueueEdit(AGENT, last, "edit-last");
    const agentsHeldByOpenEdit = mailbox.agentsWithEditHolds();

    const report: Report = {
      savedEdits: SAVED_EDITS,
      holdsAfterSavedEdits,
      holdsAfterAgentRemoval,
      agentsHeldByOpenEdit,
      passed: holdsAfterSavedEdits <= 1 && holdsAfterAgentRemoval === 2 && agentsHeldByOpenEdit.join() === AGENT,
    };
    mkdirSync(OUT, { recursive: true });
    writeFileSync(join(OUT, "report.json"), `${JSON.stringify(report, null, 2)}\n`);
    process.stdout.write(`${JSON.stringify(report, null, 2)}\n`);
    process.exitCode = report.passed ? 0 : 1;
  } finally {
    session.disconnect();
    database.close();
    await rm(root, { recursive: true, force: true });
  }
}

await main();
