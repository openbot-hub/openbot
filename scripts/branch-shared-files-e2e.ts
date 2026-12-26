import assert from "node:assert/strict";
import { randomBytes } from "node:crypto";
import { existsSync, mkdirSync, readdirSync, writeFileSync } from "node:fs";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { basename, join, resolve } from "node:path";
import type { AgentEvent, AttachmentSummary, ConversationMessage } from "@openbot/contracts/ipc";
import { LOCAL_SERVER_ID } from "@openbot/contracts/ipc";
import { translateFor } from "@openbot/i18n";
import { plugin } from "bun";
import { Effect } from "effect";
import { ConversationRuntime } from "../src/backend/agent/conversation-runtime";
import { AgentStore } from "../src/backend/agent-store";
import { AgentTasks } from "../src/backend/agent-tasks/agent-tasks";
import { AgentThreadStore } from "../src/backend/agent-threads/agent-thread-store";
import { runCauseEffect } from "../src/backend/effect-boundary";
import { MailboxStore } from "../src/backend/mailbox-store";
import { OpenBotDatabase } from "../src/backend/openbot-database";
import { agentThreadModels } from "./agent-thread-models";

const OUT = join(resolve(import.meta.dirname, ".."), ".openbot-build", "branch-shared-files-e2e");
const BRANCHES = 7;

interface Step {
  name: string;
  passed: boolean;
  detail?: unknown;
  error?: string;
}

const report: { passed: boolean; steps: Step[] } = { passed: false, steps: [] };
const root = await mkdtemp(join(tmpdir(), "openbot-branch-shared-files-"));
const opened: string[] = [];

plugin({
  name: "branch-shared-files-electron-boundary",
  setup(build) {
    build.module("electron", () => ({
      loader: "object",
      exports: {
        app: { getPath: () => join(root, "user-data") },
        BrowserWindow: class {},
        dialog: {},
        ipcMain: {},
        protocol: {},
        shell: {
          openPath: async (path: string) => {
            opened.push(path);
            return "";
          },
          showItemInFolder: (path: string) => {
            opened.push(path);
          },
        },
      },
    }));
  },
});

async function step(name: string, run: () => Promise<unknown>): Promise<void> {
  process.stdout.write(`- ${name}\n`);
  try {
    report.steps.push({ name, passed: true, detail: await run() });
  } catch (error) {
    report.steps.push({ name, passed: false, error: error instanceof Error ? error.message : String(error) });
    throw error;
  }
}

async function profile(name: string) {
  const folder = join(root, name);
  const database = new OpenBotDatabase(join(folder, "state"));
  const store = new AgentStore(join(folder, "state"), join(folder, "home"), database);
  const mailbox = new MailboxStore(join(folder, "state"), store.sharedRoot, database);
  const conversation = new ConversationRuntime(
    store,
    () => {},
    () => store.list(),
  );
  const threads = new AgentThreadStore(database);
  const tasks = new AgentTasks({
    store: threads,
    mailbox,
    conversation,
    models: agentThreadModels(store),
    hooks: {
      emit: (_event: AgentEvent) => {},
      agent: (agentId) => store.list().find((agent) => agent.id === agentId),
      defaultTaskLimit: () => 4,
      hold: () => null,
      queued: () => {},
      messagedTask: () => {},
      reportShown: () => Effect.void,
      turnActive: () => false,
      backgroundWork: () => false,
      waitsForUser: () => false,
      activeRoutineIds: () => new Set<string>(),
      archived: () => Effect.void,
      turnAnswer: () => null,
      closeTask: () => Effect.void,
      fork: () => {},
    },
  });
  await runCauseEffect(store.initialize());
  await runCauseEffect(mailbox.initialize());
  const createAgent = (agentName: string) =>
    runCauseEffect(
      store.createAgent({
        name: agentName,
        description: "Works on files",
        avatarSeed: agentName.toLowerCase(),
        avatarHue: null,
      }),
    );
  const agent = await createAgent("Lead");
  const mainThread = store.ensureThreadIdNow(agent.id);

  const source = (fileName: string, bytes: Uint8Array) => {
    const path = join(folder, fileName);
    writeFileSync(path, bytes);
    return path;
  };
  const show = async (id: string, attachments: AttachmentSummary[], staged: string[]) => {
    const snapshot = conversation.ensureSnapshot(agent.id, mainThread);
    const message: ConversationMessage = {
      id,
      turnId: `turn-${id}`,
      author: "assistant",
      source: "assistant",
      text: "The file is ready.",
      createdAt: new Date(Date.now() + snapshot.messages.length).toISOString(),
      status: "completed",
      attachments,
    };
    snapshot.messages.push(message);
    snapshot.revision = mailbox.persistGeneratedAttachmentsWithConversation(snapshot, "e2e.files", {}, staged).revision;
  };
  const attach = async (id: string, path: string, sent: AttachmentSummary[] = []) => {
    const copy = await runCauseEffect(
      mailbox.stageGeneratedCopy({
        sourcePath: path,
        name: basename(path),
        mimeType: "image/png",
        ownerAgentId: agent.id,
        ownerThreadId: mainThread,
      }),
    );
    await show(id, [...sent, copy], [copy.id]);
    return copy;
  };
  const branch = (messageId: string, requestId: string = crypto.randomUUID()) =>
    runCauseEffect(tasks.branch({ agentId: agent.id, taskId: null, messageId, requestId }));
  const filesOf = (threadId: string) =>
    conversation
      .ensureSnapshot(agent.id, threadId)
      .messages.flatMap((message) => message.attachments ?? [])
      .map((attachment) => attachment.id);
  const readable = async (ids: readonly string[]) =>
    (await Promise.all(ids.map((id) => runCauseEffect(mailbox.resolveAttachment(id))))).filter(Boolean).length;
  const lastMessage = (threadId: string) => {
    const message = conversation.ensureSnapshot(agent.id, threadId).messages.at(-1);
    assert.ok(message);
    return message.id;
  };
  const restart = async () => {
    const restarted = new MailboxStore(join(folder, "state"), store.sharedRoot, database);
    await runCauseEffect(restarted.initialize());
    return restarted;
  };
  const generated = join(store.sharedRoot, "Transfers", "generated");
  const folders = () => (existsSync(generated) ? readdirSync(generated).length : 0);
  return {
    agent,
    attach,
    branch,
    database,
    filesOf,
    folders,
    lastMessage,
    mailbox,
    mainThread,
    readable,
    restart,
    source,
    tasks,
    threads,
  };
}

const image = randomBytes(1_960_000);

try {
  await step("The first branch stores each file once, and more branches store nothing", async () => {
    const app = await profile("branches");
    const path = app.source("image.png", image);
    const originals: string[] = [];
    for (let index = 0; index < 4; index += 1) originals.push((await app.attach(`answer-${index}`, path)).id);
    const before = app.folders();
    const branched: string[] = [];
    const folders: number[] = [];
    for (let index = 0; index < BRANCHES; index += 1) {
      branched.push(...app.filesOf((await app.branch("answer-3")).threadId));
      folders.push(app.folders());
    }
    assert.equal(before, 4);
    assert.deepEqual(new Set(folders), new Set([before + 1]), "All branches share one copy of the four same files.");
    assert.equal(new Set([...originals, ...branched]).size, 4 * (BRANCHES + 1), "Each file has its own ID.");
    assert.equal(await app.readable(branched), 4 * BRANCHES);
    const restarted = await app.restart();
    for (const id of branched) assert.ok(await runCauseEffect(restarted.resolveAttachment(id)));
    app.database.close();
    return { before, after: folders.at(-1), branches: BRANCHES, files: branched.length };
  });

  await step("A branch of a branch, and a branch after a restart, use the same copy", async () => {
    const app = await profile("nested");
    await app.attach("answer", app.source("image.png", image));
    const first = await app.branch("answer");
    const answer = app.lastMessage(first.threadId);
    const nested = await runCauseEffect(
      app.tasks.branch({
        agentId: app.agent.id,
        taskId: first.taskId,
        messageId: answer,
        requestId: crypto.randomUUID(),
      }),
    );
    assert.equal(app.folders(), 2);
    assert.equal(await app.readable(app.filesOf(nested.threadId)), 1);
    const [original] = app.filesOf(app.mainThread);
    assert.ok(original);
    const restarted = await app.restart();
    const later = await runCauseEffect(
      restarted.stageBranchFile({
        attachmentId: original,
        ownerAgentId: app.agent.id,
        ownerThreadId: "openbot-thread-later",
      }),
    );
    assert.ok(later);
    assert.equal(app.folders(), 2);
    app.database.close();
  });

  await step("A delete keeps a file until the last branch that uses it", async () => {
    const app = await profile("deletes");
    const original = await app.attach("answer", app.source("image.png", image));
    const [first] = app.filesOf((await app.branch("answer")).threadId);
    const [second] = app.filesOf((await app.branch("answer")).threadId);
    assert.ok(first && second);
    await runCauseEffect(app.mailbox.deleteStoredFiles([original.id]));
    assert.equal(await app.readable([original.id]), 0);
    assert.equal(await app.readable([first, second]), 2, "The branches do not use the file of the source chat.");
    const path = app.mailbox.attachmentPath(second);
    assert.ok(path);
    await runCauseEffect(app.mailbox.deleteStoredFiles([first]));
    assert.equal(await app.readable([second]), 1);
    await runCauseEffect(app.mailbox.deleteStoredFiles([second]));
    assert.equal(existsSync(path), false, "The last delete removes the file.");
    app.database.close();
  });

  await step("A branch that fails leaves no file, and keeps the files of the other branches", async () => {
    const app = await profile("failed");
    const original = await app.attach("answer", app.source("image.png", image));
    const save = app.threads.branch.bind(app.threads);
    const fail = () => {
      throw new Error("The disk is full.");
    };
    app.threads.branch = fail;
    await assert.rejects(app.branch("answer"));
    assert.equal(app.folders(), 1, "A first branch that fails leaves no copy.");
    app.threads.branch = save;
    const [kept] = app.filesOf((await app.branch("answer")).threadId);
    assert.ok(kept);
    app.threads.branch = fail;
    await assert.rejects(app.branch("answer"));
    assert.equal(await app.readable([original.id, kept]), 2);
    assert.equal(app.mailbox.listStoredFiles().length, 2, "A failed branch leaves no record.");
    app.database.close();
  });

  await step("A delete during a new branch keeps the file for it", async () => {
    const app = await profile("race");
    const original = await app.attach("answer", app.source("image.png", image));
    const [first] = app.filesOf((await app.branch("answer")).threadId);
    assert.ok(first);
    const staged = await runCauseEffect(
      app.mailbox.stageBranchFile({
        attachmentId: original.id,
        ownerAgentId: app.agent.id,
        ownerThreadId: "openbot-thread-race",
      }),
    );
    assert.ok(staged);
    assert.equal(app.mailbox.attachmentPath(staged.id), app.mailbox.attachmentPath(first));
    await runCauseEffect(app.mailbox.deleteStoredFiles([original.id, first]));
    app.mailbox.persistGeneratedAttachmentsWith([staged.id], "e2e.branch", () => null);
    assert.equal(await app.readable([staged.id]), 1);
    app.database.close();
  });

  await step("An edit of the agent in a sent or an attached file does not change the branches", async () => {
    const app = await profile("agent-edit");
    const [draft] = await runCauseEffect(app.mailbox.prepareAttachments([app.source("costs.csv", image)]));
    assert.ok(draft);
    await runCauseEffect(
      app.mailbox.enqueue({
        sender: { kind: "user" },
        recipientAgentIds: [app.agent.id],
        text: "Add the totals.",
        draftIds: [draft.id],
        idempotencyKey: "e2e-sent",
      }),
    );
    const sent = app.mailbox.deliveryForKey("e2e-sent")?.delivery.attachments[0];
    assert.ok(sent);
    const attached = await app.attach("answer", app.source("chart.png", randomBytes(4000)), [sent]);
    const branched = app.filesOf((await app.branch("answer")).threadId);
    assert.equal(branched.length, 2);
    for (const id of [sent.id, attached.id]) {
      const path = app.mailbox.attachmentPath(id);
      assert.ok(path);
      writeFileSync(path, "Edited by the agent");
    }
    assert.equal(await app.readable(branched), 2);
    await runCauseEffect(app.mailbox.deleteAgentData(app.agent.id));
    assert.equal(app.folders(), 0, "The delete of the agent removes the files of its branches.");
    app.database.close();
  });

  await step("Open keeps the file of the chat, and gives a branch a file of its own first", async () => {
    const app = await profile("open");
    const original = await app.attach("answer", app.source("image.png", image));
    const [first] = app.filesOf((await app.branch("answer")).threadId);
    const [second] = app.filesOf((await app.branch("answer")).threadId);
    const [third] = app.filesOf((await app.branch("answer")).threadId);
    assert.ok(first && second && third);
    const { openAttachmentForServer } = await import("../src/main/ipc/attachment-handlers");
    const platform = Object.getOwnPropertyDescriptor(process, "platform");
    assert.ok(platform);
    Object.defineProperty(process, "platform", { ...platform, value: "darwin" });
    const use = async (attachmentId: string, action: "open" | "reveal") => {
      const before = opened.length;
      await openAttachmentForServer(
        {
          mailbox: app.mailbox,
          remoteServers: { downloadAttachment: () => Effect.die(new Error("No joined server.")) },
          getMainWindow: () => null,
          translate: translateFor("en"),
        },
        LOCAL_SERVER_ID,
        { attachmentId, action },
      );
      const path = opened[before];
      assert.ok(path);
      return path;
    };
    try {
      assert.equal(await use(original.id, "open"), app.mailbox.attachmentPath(original.id));
      assert.equal(app.folders(), 2, "Open in the source chat makes no copy.");

      const path = await use(first, "open");
      assert.equal(app.folders(), 3);
      assert.equal(await use(first, "open"), path, "A second Open gives the same file.");
      assert.equal(app.folders(), 3);
      writeFileSync(path, "My edit");
      assert.equal(await app.readable([original.id, second, third]), 3, "A save changes only the opened branch.");
      assert.equal(app.mailbox.attachmentPath(second), app.mailbox.attachmentPath(third));

      const revealed = await use(second, "reveal");
      writeFileSync(revealed, "Another edit");
      assert.equal(await app.readable([original.id, third]), 2, "Show in folder also gives a file of its own.");

      const pair: string[] = [];
      for (let index = 0; index < 2; index += 1) pair.push(...app.filesOf((await app.branch("answer")).threadId));
      const start = opened.length;
      await Promise.all(pair.map((id) => use(id, "open")));
      const together = opened.slice(start);
      assert.equal(new Set(together).size, 2, "Two branches that open a file at the same time get two files.");
      for (const file of together) writeFileSync(file, "Edit");
      for (const id of pair) assert.ok(together.includes(app.mailbox.attachmentPath(id) ?? ""));
      assert.equal(await app.readable([original.id, third]), 2);

      await use(third, "open");
      const [later] = app.filesOf((await app.branch("answer")).threadId);
      assert.ok(later);
      assert.notEqual(app.mailbox.attachmentPath(later), app.mailbox.attachmentPath(third));
      const restarted = await app.restart();
      for (const id of [third, later]) assert.ok(await runCauseEffect(restarted.resolveAttachment(id)));
    } finally {
      Object.defineProperty(process, "platform", platform);
    }
    app.database.close();
  });

  report.passed = true;
} finally {
  mkdirSync(OUT, { recursive: true });
  writeFileSync(join(OUT, "report.json"), `${JSON.stringify(report, null, 2)}\n`);
  await rm(root, { recursive: true, force: true });
}

process.stdout.write(`Branch shared files E2E passed: ${join(OUT, "report.json")}\n`);
