import assert from "node:assert/strict";
import { randomBytes, randomUUID } from "node:crypto";
import {
  copyFile,
  lstat,
  mkdir,
  mkdtemp,
  open,
  readFile,
  rename,
  rm,
  stat,
  symlink,
  utimes,
  writeFile,
} from "node:fs/promises";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import type { AttachmentSummary, ConversationMessage } from "@openbot/contracts/ipc";
import { plugin } from "bun";
import { Effect } from "effect";
import { ConversationRuntime } from "../src/backend/agent/conversation-runtime";
import { AgentStore } from "../src/backend/agent-store";
import { AgentTasks } from "../src/backend/agent-tasks/agent-tasks";
import { AgentThreadStore } from "../src/backend/agent-threads/agent-thread-store";
import { AttachmentFiles, TRANSFERS_FOLDER } from "../src/backend/attachment-files";
import { runCauseEffect } from "../src/backend/effect-boundary";
import { MailboxStore } from "../src/backend/mailbox-store";
import { OpenBotDatabase } from "../src/backend/openbot-database";
import { StorageUsageScanner } from "../src/backend/storage-usage";
import { agentThreadModels } from "./agent-thread-models";

plugin({
  name: "attachment-dedup-electron-stub",
  setup(build) {
    build.module("electron", () => ({
      loader: "object",
      exports: { app: {}, BrowserWindow: class {}, dialog: {}, ipcMain: {}, protocol: {}, shell: {} },
    }));
  },
});

const { ensureOwnerWritable } = await import("../src/main/ipc/attachment-handlers");
const HARD_LINKS_ENABLED = process.platform !== "win32";

const OUT = join(resolve(import.meta.dirname, ".."), ".openbot-build", "attachment-deduplication-e2e");

interface Step {
  name: string;
  passed: boolean;
  detail?: unknown;
  error?: string;
}

const report: { passed: boolean; steps: Step[] } = { passed: false, steps: [] };
const root = await mkdtemp(join(tmpdir(), "openbot-attachment-dedup-"));

async function step(name: string, run: () => Promise<unknown>) {
  try {
    const detail = await run();
    report.steps.push({ name, passed: true, ...(detail === undefined ? {} : { detail }) });
    process.stdout.write(`ok ${name}\n`);
  } catch (error) {
    const message = error instanceof Error ? `${error.message}\n${error.stack ?? ""}` : String(error);
    report.steps.push({ name, passed: false, error: message });
    process.stdout.write(`FAIL ${name}: ${message}\n`);
    throw error;
  }
}

async function inodeOf(path: string): Promise<{ dev: bigint; ino: bigint; nlink: bigint; size: bigint; mode: number }> {
  const info = await lstat(path, { bigint: true });
  return { dev: info.dev, ino: info.ino, nlink: info.nlink, size: info.size, mode: Number(info.mode) & 0o777 };
}

function must<T>(value: T | null | undefined, label: string): T {
  assert.ok(value !== null && value !== undefined, `Expected ${label}`);
  return value;
}

async function createProfile(name: string) {
  const folder = join(root, name);
  const stateDir = join(folder, "state");
  const workspacesRoot = join(folder, "workspaces");
  const sourcesDir = join(folder, "sources");
  await Promise.all([
    mkdir(stateDir, { recursive: true }),
    mkdir(workspacesRoot, { recursive: true }),
    mkdir(sourcesDir, { recursive: true }),
  ]);
  const database = new OpenBotDatabase(join(stateDir, "openbot.db"));
  await runCauseEffect(database.initialize());
  const store = new AgentStore(stateDir, workspacesRoot, database);
  await runCauseEffect(store.initialize());
  const agentA = await runCauseEffect(
    store.createAgent({
      name: "Alpha",
      description: "Assistant",
      avatarSeed: "alpha-seed",
      avatarHue: null,
      provider: "codex",
    }),
  );
  const agentB = await runCauseEffect(
    store.createAgent({
      name: "Beta",
      description: "Assistant",
      avatarSeed: "beta-seed",
      avatarHue: null,
      provider: "codex",
    }),
  );
  const mailbox = new MailboxStore(stateDir, store.sharedRoot, database);
  await runCauseEffect(mailbox.initialize());
  const threads = new AgentThreadStore(database);
  const conversation = new ConversationRuntime(
    store,
    () => undefined,
    () => store.list(),
    (id) => store.list().find((agent) => agent.id === id),
  );
  const tasks = new AgentTasks({
    store: threads,
    mailbox,
    conversation,
    models: agentThreadModels(store),
    hooks: {
      emit: () => undefined,
      agent: (id) => store.list().find((agent) => agent.id === id),
      defaultTaskLimit: () => 20,
      hold: () => null,
      queued: () => undefined,
      messagedTask: () => undefined,
      reportShown: () => Effect.void,
      turnActive: () => false,
      backgroundWork: () => false,
      waitsForUser: () => false,
      activeRoutineIds: () => new Set(),
      archived: () => Effect.void,
      turnAnswer: () => null,
      closeTask: () => Effect.void,
      fork: () => undefined,
    },
  });
  const mainThreadA = store.ensureThreadIdNow(agentA.id);
  conversation.ensureSnapshot(agentA.id, mainThreadA);
  const writeSource = async (fileName: string, bytes: Uint8Array) => {
    const path = join(sourcesDir, fileName);
    await writeFile(path, bytes);
    return path;
  };
  const showGenerated = async (
    agentId: string,
    threadId: string,
    messageId: string,
    attachments: AttachmentSummary[],
  ) => {
    const snapshot = conversation.ensureSnapshot(agentId, threadId);
    const message: ConversationMessage = {
      id: messageId,
      author: "assistant",
      source: "assistant",
      text: "attached",
      createdAt: new Date().toISOString(),
      status: "completed",
      itemType: "agent_attachment",
      attachments,
    };
    snapshot.messages.push(message);
    snapshot.revision = mailbox.persistGeneratedAttachmentsWithConversation(
      snapshot,
      "attachment.test",
      { messageId },
      attachments.map((item) => item.id),
    ).revision;
  };
  const restartMailbox = async () => {
    const next = new MailboxStore(stateDir, store.sharedRoot, database);
    await runCauseEffect(next.initialize());
    return next;
  };
  const sendFiles = async (recipientAgentId: string, text: string, paths: string[]) => {
    const drafts = await runCauseEffect(mailbox.prepareAttachments(paths));
    const receipt = await runCauseEffect(
      mailbox.enqueue({
        sender: { kind: "user" },
        recipientAgentIds: [recipientAgentId],
        text,
        draftIds: drafts.map((draft) => draft.id),
      }),
    );
    return mailbox
      .listStoredFiles()
      .filter((file) => file.messageId === receipt.messageId)
      .map((file) => file.attachment);
  };
  return {
    agentA,
    agentB,
    conversation,
    database,
    folder,
    mailbox,
    mainThreadA,
    restartMailbox,
    sendFiles,
    showGenerated,
    stateDir,
    store,
    tasks,
    writeSource,
  };
}

const pdfBytes = Buffer.concat([Buffer.from("%PDF-1.7\n"), randomBytes(128 * 1024)]);
const sameSizeOtherBytes = Buffer.concat([Buffer.from("%PDF-1.7\n"), randomBytes(128 * 1024)]);
assert.equal(pdfBytes.byteLength, sameSizeOtherBytes.byteLength);
assert.notDeepEqual(pdfBytes, sameSizeOtherBytes);

try {
  await step(
    "Write-time deduplication shares one inode across sends, generated files, and intra-batch copies",
    async () => {
      const app = await createProfile("write-time");
      const pdfPath = await app.writeSource("design.pdf", pdfBytes);
      const secondCopyPath = await app.writeSource("design-renamed.pdf", pdfBytes);
      const differentSameSizePath = await app.writeSource("other.pdf", sameSizeOtherBytes);

      const sentA = await app.sendFiles(app.agentA.id, "same file twice", [pdfPath, secondCopyPath]);
      const sentB = await app.sendFiles(app.agentB.id, "same and different", [pdfPath, differentSameSizePath]);

      const handle = await open(pdfPath, "r");
      let stagedIds: AttachmentSummary[] = [];
      try {
        stagedIds = await runCauseEffect(
          app.mailbox.stageGeneratedAttachments({
            sources: [{ path: pdfPath, handle }],
            ownerAgentId: app.agentA.id,
            ownerThreadId: app.mainThreadA,
          }),
        );
      } finally {
        await handle.close();
      }
      await app.showGenerated(app.agentA.id, app.mainThreadA, "msg-staged", stagedIds);

      const storedFromBytes = await runCauseEffect(
        app.mailbox.storeGeneratedAttachment({
          bytes: pdfBytes,
          name: "from-bytes.pdf",
          mimeType: "application/pdf",
          ownerAgentId: app.agentB.id,
          ownerThreadId: null,
        }),
      );

      const storedFromPath = await runCauseEffect(
        app.mailbox.storeGeneratedAttachment({
          sourcePath: pdfPath,
          name: "from-path.pdf",
          mimeType: "application/pdf",
          ownerAgentId: app.agentA.id,
          ownerThreadId: app.mainThreadA,
        }),
      );

      const identicalIds = [
        must(sentA[0], "sentA[0]").id,
        must(sentA[1], "sentA[1]").id,
        must(sentB[0], "sentB[0]").id,
        must(stagedIds[0], "stagedIds[0]").id,
        storedFromBytes.id,
        storedFromPath.id,
      ];
      const differentId = must(sentB[1], "sentB[1]").id;

      assert.equal(new Set(identicalIds).size, 6);
      const paths = identicalIds.map((id) => must(app.mailbox.attachmentPath(id), `path for ${id}`));
      assert.equal(new Set(paths).size, 6);

      const inodes = await Promise.all(paths.map(inodeOf));
      const firstInode = must(inodes[0], "firstInode");
      const uniqueInodes = new Set(inodes.map((info) => `${info.dev}:${info.ino}`));
      if (HARD_LINKS_ENABLED) {
        assert.equal(uniqueInodes.size, 1, "All six identical attachments must share one inode.");
        assert.equal(firstInode.nlink, 6n);
        assert.equal(firstInode.mode & 0o222, 0);
      }

      const differentPath = must(app.mailbox.attachmentPath(differentId), "differentPath");
      const differentInode = await inodeOf(differentPath);
      assert.notEqual(
        `${differentInode.dev}:${differentInode.ino}`,
        `${firstInode.dev}:${firstInode.ino}`,
        "Same-size file with different bytes must get its own inode.",
      );
      assert.deepEqual(await readFile(differentPath), sameSizeOtherBytes);

      for (const id of [...identicalIds, differentId]) {
        const resolved = await runCauseEffect(app.mailbox.resolveAttachment(id));
        assert.ok(resolved);
      }

      app.database.close();
      return { identicalCopies: identicalIds.length, uniqueInodes: uniqueInodes.size, nlink: Number(firstInode.nlink) };
    },
  );

  await step("Independent deletion keeps remaining links intact and frees the last link", async () => {
    const app = await createProfile("deletion");
    const pdfPath = await app.writeSource("shared.pdf", pdfBytes);

    const sentA = await app.sendFiles(app.agentA.id, "for alpha", [pdfPath]);
    const sentB = await app.sendFiles(app.agentB.id, "for beta", [pdfPath]);
    assert.equal(sentA.length, 1);
    assert.equal(sentB.length, 1);
    const genB = await runCauseEffect(
      app.mailbox.storeGeneratedAttachment({
        bytes: pdfBytes,
        name: "beta-copy.pdf",
        mimeType: "application/pdf",
        ownerAgentId: app.agentB.id,
        ownerThreadId: null,
      }),
    );
    const discarded = await runCauseEffect(
      app.mailbox.stageGenerated({
        bytes: pdfBytes,
        name: "discarded.pdf",
        mimeType: "application/pdf",
        ownerAgentId: app.agentB.id,
        ownerThreadId: null,
      }),
    );

    const sentBFirst = must(sentB[0], "sentB[0]");
    const pathB = must(app.mailbox.attachmentPath(sentBFirst.id), "pathB");
    if (HARD_LINKS_ENABLED) assert.equal((await inodeOf(pathB)).nlink, 4n);

    await runCauseEffect(app.mailbox.discardStagedGeneratedAttachments([discarded.id]));
    if (HARD_LINKS_ENABLED) assert.equal((await inodeOf(pathB)).nlink, 3n);

    await runCauseEffect(app.mailbox.deleteAgentData(app.agentA.id));
    if (HARD_LINKS_ENABLED) assert.equal((await inodeOf(pathB)).nlink, 2n);
    assert.ok(await runCauseEffect(app.mailbox.resolveAttachment(sentBFirst.id)));
    assert.ok(await runCauseEffect(app.mailbox.resolveAttachment(genB.id)));

    await runCauseEffect(app.mailbox.deleteStoredFiles([sentBFirst.id]));
    const pathGenB = must(app.mailbox.attachmentPath(genB.id), "pathGenB");
    if (HARD_LINKS_ENABLED) assert.equal((await inodeOf(pathGenB)).nlink, 1n);
    assert.ok(await runCauseEffect(app.mailbox.resolveAttachment(genB.id)));

    await runCauseEffect(app.mailbox.deleteStoredFiles([genB.id]));
    assert.equal(await runCauseEffect(app.mailbox.resolveAttachment(genB.id)), null);
    await assert.rejects(() => lstat(pathGenB));

    app.database.close();
  });

  await step("In-place edit protection and working copies preserve shared attachments", async () => {
    const app = await createProfile("write-protection");
    const first = await runCauseEffect(
      app.mailbox.storeGeneratedAttachment({
        bytes: pdfBytes,
        name: "one.pdf",
        mimeType: "application/pdf",
        ownerAgentId: app.agentA.id,
        ownerThreadId: app.mainThreadA,
      }),
    );
    const second = await runCauseEffect(
      app.mailbox.storeGeneratedAttachment({
        bytes: pdfBytes,
        name: "two.pdf",
        mimeType: "application/pdf",
        ownerAgentId: app.agentB.id,
        ownerThreadId: null,
      }),
    );

    const pathOne = must(app.mailbox.attachmentPath(first.id), "pathOne");
    const pathTwo = must(app.mailbox.attachmentPath(second.id), "pathTwo");

    if (process.platform !== "win32") {
      await assert.rejects(() => writeFile(pathOne, "corrupt"), /EACCES|EPERM/);
      assert.ok(await runCauseEffect(app.mailbox.resolveAttachment(first.id)));
      assert.ok(await runCauseEffect(app.mailbox.resolveAttachment(second.id)));
    }

    const workingCopy = await runCauseEffect(app.mailbox.attachmentPathToOpen(first.id));
    assert.ok(workingCopy);
    assert.notEqual(workingCopy, pathOne);
    if (process.platform !== "win32") assert.equal((await stat(workingCopy)).mode & 0o777, 0o600);
    await writeFile(workingCopy, "edited-working-copy");
    assert.ok(await runCauseEffect(app.mailbox.resolveAttachment(first.id)));
    assert.ok(await runCauseEffect(app.mailbox.resolveAttachment(second.id)));

    const atomicReplacement = join(dirname(pathOne), ".atomic-replace.tmp");
    await writeFile(atomicReplacement, "replaced-only-one");
    await rename(atomicReplacement, pathOne);
    assert.equal(await runCauseEffect(app.mailbox.resolveAttachment(first.id)), null);
    assert.ok(await runCauseEffect(app.mailbox.resolveAttachment(second.id)));
    assert.deepEqual(await readFile(pathTwo), pdfBytes);

    app.database.close();
  });

  await step("Chat branching shares one inode across all branches and survives restart", async () => {
    const app = await createProfile("branching");
    const pdfPath = await app.writeSource("deck.pdf", pdfBytes);
    for (let index = 0; index < 3; index += 1) {
      const staged = await runCauseEffect(
        app.mailbox.stageGenerated({
          sourcePath: pdfPath,
          name: `deck-${index}.pdf`,
          mimeType: "application/pdf",
          ownerAgentId: app.agentA.id,
          ownerThreadId: app.mainThreadA,
        }),
      );
      await app.showGenerated(app.agentA.id, app.mainThreadA, `answer-${index}`, [staged]);
    }
    const allIds = new Set(
      app.conversation
        .ensureSnapshot(app.agentA.id, app.mainThreadA)
        .messages.flatMap((message) => message.attachments ?? [])
        .map((item) => item.id),
    );
    for (let index = 0; index < 5; index += 1) {
      const branched = await runCauseEffect(
        app.tasks.branch({
          agentId: app.agentA.id,
          taskId: null,
          messageId: "answer-2",
          requestId: randomUUID(),
        }),
      );
      for (const message of app.conversation.ensureSnapshot(app.agentA.id, branched.threadId).messages) {
        for (const attachment of message.attachments ?? []) allIds.add(attachment.id);
      }
    }
    assert.equal(allIds.size, 3 * 6);
    const inodes = await Promise.all([...allIds].map((id) => inodeOf(must(app.mailbox.attachmentPath(id), id))));
    if (HARD_LINKS_ENABLED) assert.equal(new Set(inodes.map((info) => `${info.dev}:${info.ino}`)).size, 1);
    const restarted = await app.restartMailbox();
    for (const id of allIds) assert.ok(await runCauseEffect(restarted.resolveAttachment(id)));

    app.database.close();
  });

  await step(
    "Existing duplicates consolidate safely without touching corrupted files, and Storage counts once",
    async () => {
      const app = await createProfile("consolidate-and-storage");
      const pdfPath = await app.writeSource("report.pdf", pdfBytes);

      const sent = await app.sendFiles(app.agentA.id, "original", [pdfPath]);
      const gen1 = await runCauseEffect(
        app.mailbox.storeGeneratedAttachment({
          bytes: pdfBytes,
          name: "copy-1.pdf",
          mimeType: "application/pdf",
          ownerAgentId: app.agentA.id,
          ownerThreadId: app.mainThreadA,
        }),
      );
      const gen2 = await runCauseEffect(
        app.mailbox.storeGeneratedAttachment({
          bytes: pdfBytes,
          name: "copy-2.pdf",
          mimeType: "application/pdf",
          ownerAgentId: app.agentB.id,
          ownerThreadId: null,
        }),
      );
      const corrupted = await runCauseEffect(
        app.mailbox.storeGeneratedAttachment({
          bytes: pdfBytes,
          name: "corrupted.pdf",
          mimeType: "application/pdf",
          ownerAgentId: app.agentB.id,
          ownerThreadId: null,
        }),
      );

      const splitCopy = async (targetPath: string, bytes: Uint8Array) => {
        const temp = join(dirname(targetPath), `.split-${randomUUID()}`);
        await writeFile(temp, bytes, { mode: 0o600 });
        await rename(temp, targetPath);
      };
      const pathSent = must(app.mailbox.attachmentPath(must(sent[0], "sent[0]").id), "pathSent");
      const pathGen1 = must(app.mailbox.attachmentPath(gen1.id), "pathGen1");
      const pathGen2 = must(app.mailbox.attachmentPath(gen2.id), "pathGen2");
      const pathCorrupted = must(app.mailbox.attachmentPath(corrupted.id), "pathCorrupted");

      await splitCopy(pathSent, pdfBytes);
      await splitCopy(pathGen1, pdfBytes);
      await splitCopy(pathGen2, pdfBytes);
      await splitCopy(pathCorrupted, sameSizeOtherBytes);

      const staleLeftover = join(dirname(pathGen1), `.dedup-${randomUUID()}`);
      const staleProbe = join(app.store.sharedRoot, TRANSFERS_FOLDER, `.link-probe-src-${randomUUID()}`);
      await writeFile(staleLeftover, "leftover");
      await writeFile(staleProbe, "p");

      const beforeInodes = new Set(
        (await Promise.all([pathSent, pathGen1, pathGen2].map(inodeOf))).map((info) => `${info.dev}:${info.ino}`),
      );
      assert.equal(beforeInodes.size, 3);

      const unsettledPass = await runCauseEffect(app.mailbox.consolidateDuplicateFiles());
      assert.equal(unsettledPass.consolidatedFiles, 0, "Unsettled files modified <2s ago must be skipped.");
      await assert.rejects(() => lstat(staleLeftover), "Stale .dedup-* crash leftovers must be cleaned up.");
      await assert.rejects(() => lstat(staleProbe), "Stale .link-probe-* crash leftovers must be cleaned up.");

      const firstPass = await runCauseEffect(app.mailbox.consolidateDuplicateFiles({ allowUnsettled: true }));
      if (HARD_LINKS_ENABLED) {
        assert.equal(firstPass.consolidatedFiles, 2);
        assert.equal(firstPass.reclaimedBytes, pdfBytes.byteLength * 2);
        const afterInodes = new Set(
          (await Promise.all([pathSent, pathGen1, pathGen2].map(inodeOf))).map((info) => `${info.dev}:${info.ino}`),
        );
        assert.equal(afterInodes.size, 1);
      }
      assert.deepEqual(await readFile(pathCorrupted), sameSizeOtherBytes);
      assert.equal(await runCauseEffect(app.mailbox.resolveAttachment(corrupted.id)), null);

      const secondPass = await runCauseEffect(app.mailbox.consolidateDuplicateFiles({ allowUnsettled: true }));
      assert.equal(secondPass.consolidatedFiles, 0);
      assert.equal(secondPass.reclaimedBytes, 0);

      const scanner = new StorageUsageScanner({
        roots: {
          database: join(app.stateDir, "openbot.db"),
          downloads: join(app.folder, "downloads"),
          shared: { root: app.store.sharedRoot, skippedFolders: [TRANSFERS_FOLDER] },
          caches: [],
          logs: [],
          runtimes: null,
          data: app.folder,
        },
        database: () => app.database.connection,
        mailbox: {
          listStoredFiles: (ids) => app.mailbox.listStoredFiles(ids),
          deleteStoredFile: (fileId) => app.mailbox.deleteStoredFile(fileId),
        },
        agents: () => app.store.list().map((agent) => ({ id: agent.id, workspacePath: agent.workspacePath })),
      });
      const hostScan = await runCauseEffect(scanner.scan({ scope: "host" }));
      const attachmentsRow = hostScan.usage.breakdown.find((row) => row.category === "attachments");
      const generatedRow = hostScan.usage.breakdown.find((row) => row.category === "generated");
      assert.ok(attachmentsRow && generatedRow);
      if (HARD_LINKS_ENABLED) {
        assert.equal(attachmentsRow.bytes, pdfBytes.byteLength);
        assert.equal(generatedRow.bytes, sameSizeOtherBytes.byteLength);
      }

      const agentScan = await runCauseEffect(scanner.scan({ scope: "agent", agentId: app.agentA.id }));
      const agentAttachments = agentScan.usage.breakdown.find((row) => row.category === "attachments");
      const agentGenerated = agentScan.usage.breakdown.find((row) => row.category === "generated");
      assert.ok(agentAttachments && agentGenerated);
      if (HARD_LINKS_ENABLED) {
        assert.equal(agentAttachments.bytes, pdfBytes.byteLength);
        assert.equal(agentGenerated.bytes, 0);
      }

      if (HARD_LINKS_ENABLED) {
        const savedCopy = join(app.folder, "downloaded.pdf");
        await copyFile(pathSent, savedCopy);
        assert.equal((await stat(savedCopy)).mode & 0o200, 0);
        await ensureOwnerWritable(savedCopy);
        assert.notEqual((await stat(savedCopy)).mode & 0o200, 0);
      }

      app.database.close();
      return { firstPass, attachmentsBytes: attachmentsRow.bytes, generatedBytes: generatedRow.bytes };
    },
  );

  await step("Consolidation rejects canonical edits with restored mtime and refuses external symlinks", async () => {
    const folder = join(root, "ctime-and-symlink");
    const stateDir = join(folder, "state");
    const sharedRoot = join(folder, "shared");
    await Promise.all([mkdir(stateDir, { recursive: true }), mkdir(sharedRoot, { recursive: true })]);
    const files = new AttachmentFiles({ userDataPath: stateDir, sharedRoot });
    await runCauseEffect(files.initialize());

    const canonical = await runCauseEffect(
      files.storeGenerated({ bytes: pdfBytes, name: "a.pdf", mimeType: "application/pdf" }),
    );
    const duplicate = await runCauseEffect(
      files.storeGenerated({ bytes: pdfBytes, name: "b.pdf", mimeType: "application/pdf" }),
    );
    const canonicalSnap = must(
      await runCauseEffect(files.inspectManagedFile(canonical, { allowUnsettled: true })),
      "canonicalSnap",
    );
    const duplicateSnap = must(
      await runCauseEffect(files.inspectManagedFile(duplicate, { allowUnsettled: true })),
      "duplicateSnap",
    );

    const beforeStat = await lstat(canonical.path);
    await writeFile(canonical.path, sameSizeOtherBytes);
    await utimes(canonical.path, beforeStat.atime, beforeStat.mtime);

    const outcome = await runCauseEffect(files.replaceWithHardLink(canonicalSnap, duplicateSnap));
    assert.equal(outcome.outcome, "skip", "ctimeNs change must prevent replacing a good duplicate.");
    assert.deepEqual(await readFile(duplicate.path), pdfBytes);

    if (HARD_LINKS_ENABLED) {
      const outsidePath = join(folder, "outside.pdf");
      await writeFile(outsidePath, pdfBytes, { mode: 0o600 });
      const symlinkDir = join(sharedRoot, TRANSFERS_FOLDER, "generated", "symlink-case");
      await mkdir(symlinkDir, { recursive: true });
      const symlinkPath = join(symlinkDir, "outside.pdf");
      await symlink(outsidePath, symlinkPath);
      const symlinkSnap = await runCauseEffect(
        files.inspectManagedFile({ ...duplicate, path: symlinkPath }, { allowUnsettled: true }),
      );
      assert.equal(symlinkSnap, null, "Symlinks inside Transfers must not be accepted for deduplication.");
      assert.equal((await stat(outsidePath)).mode & 0o777, 0o600);
    }
  });

  report.passed = true;
} finally {
  await rm(root, { recursive: true, force: true });
  await mkdir(OUT, { recursive: true });
  await writeFile(join(OUT, "report.json"), `${JSON.stringify(report, null, 2)}\n`);
  if (!report.passed) process.exitCode = 1;
}
