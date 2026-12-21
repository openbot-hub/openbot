import assert from "node:assert/strict";
import { mkdirSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import type { EmailFolder, EmailListFlag, EmailMessageRef, EmailThreadSummary } from "@openbot/contracts/ipc";
import { Effect } from "effect";
import type { StoredEmailAccount } from "../src/main/email/email-account-store";
import { createFolder, deleteFolder, moveMessages, renameFolder, setFlags } from "../src/main/email/email-apply";
import { downloadAttachment } from "../src/main/email/email-attachment";
import { BoundedCache } from "../src/main/email/email-cache";
import { draftReplyHeaders, removeDraft, writeDraft } from "../src/main/email/email-drafts";
import { type FolderList, listFolders } from "../src/main/email/email-folders";
import { closeImap, connectImap, failureContext, type ImapSession, imapSession } from "../src/main/email/email-imap";
import { type CachedListing, type ListedPage, listMessages } from "../src/main/email/email-list";
import {
  findMessageUid,
  type InFolder,
  type ReadMessage,
  readOneMessage,
  readThread,
} from "../src/main/email/email-read";
import { appendSent, composeMessage, noTemplatePictures, SmtpPool, verifySmtp } from "../src/main/email/email-send";
import type { ListedMessage } from "../src/main/email/email-threads";
import { summarizeThreads } from "../src/main/email/email-threads";
import { EmailThrottle } from "../src/main/email/email-throttle";
import { type EmailArrival, EmailWatcher } from "../src/main/email/email-watcher";
import { startFakeMailServer } from "./fake-mail-server";

const OUT = resolve(import.meta.dirname, "../.openbot-build/fake-mail-server-e2e");
const USER = "anna@northwind.test";
const PASS = "fake-mail-password";
const ACCOUNT_ID = "fake-mail-e2e";
const STEP_TIMEOUT_MS = 60_000;
const WATCH_TIMEOUT_MS = 45_000;

interface Step {
  name: string;
  passed: boolean;
  ms: number;
  detail?: string;
  error?: string;
}

interface FolderState {
  path: string;
  messages: number;
  unread: number;
  flagged: number;
}

interface SessionState {
  selected: string | null;
  idling: boolean;
}

interface SmtpDeliveryState {
  recipients: string[];
  deliveredToInbox: boolean;
}

interface ServerState {
  folders: FolderState[];
  sessions: SessionState[];
  smtpDeliveries: SmtpDeliveryState[];
}

function isServerState(value: unknown): value is ServerState {
  if (typeof value !== "object" || value === null) return false;
  return (
    "folders" in value &&
    Array.isArray(value.folders) &&
    "sessions" in value &&
    Array.isArray(value.sessions) &&
    "smtpDeliveries" in value &&
    Array.isArray(value.smtpDeliveries)
  );
}

const server = await startFakeMailServer({ imapPort: 0, smtpPort: 0, controlPort: 0, user: USER, pass: PASS });
const controlUrl = `http://${server.host}:${server.controlPort}`;

const account: StoredEmailAccount = {
  id: ACCOUNT_ID,
  address: USER,
  name: "Anna Kowalska",
  hue: 210,
  username: USER,
  imap: { host: server.host, port: server.imapPort, security: "tls" },
  smtp: { host: server.host, port: server.smtpPort, security: "tls" },
  providerId: null,
  savesSent: false,
  aliases: [],
  aliasesFound: true,
  catchAll: false,
};
const access = { account, password: PASS };
const own = { id: ACCOUNT_ID, address: USER, aliases: [], catchAll: false };
const listings = new BoundedCache<CachedListing>(2_000);
const reads = new BoundedCache<ReadMessage>(500);

async function serverState(): Promise<ServerState> {
  const response = await fetch(`${controlUrl}/state`);
  const body = await response.json();
  if (!isServerState(body)) throw new Error("GET /state returned an unexpected body");
  return body;
}

async function folderState(path: string): Promise<FolderState> {
  const found = (await serverState()).folders.find((folder) => folder.path === path);
  if (!found) throw new Error(`the server has no folder ${path}`);
  return found;
}

async function deliver(subject: string): Promise<void> {
  const response = await fetch(`${controlUrl}/deliver`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ from: '"Mia Novak" <mia@harborline.test>', subject, text: `Body of ${subject}.` }),
  });
  assert.equal(response.status, 200, "POST /deliver answers 200");
}

function pause(ms: number): Promise<void> {
  return new Promise((done) => setTimeout(done, ms));
}

async function waitFor(label: string, check: () => Promise<boolean> | boolean, timeoutMs: number): Promise<void> {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    if (await check()) return;
    await pause(100);
  }
  throw new Error(`timed out waiting for ${label}`);
}

function withTimeout<A>(promise: Promise<A>, ms: number, label: string): Promise<A> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const timeout = new Promise<never>((_, fail) => {
    timer = setTimeout(() => fail(new Error(`${label} took longer than ${ms} ms`)), ms);
  });
  return Promise.race([promise, timeout]).finally(() => clearTimeout(timer));
}

const steps: Step[] = [];
async function step(name: string, run: () => Promise<string | undefined>): Promise<void> {
  const started = Date.now();
  try {
    const detail = await withTimeout(run(), STEP_TIMEOUT_MS, name);
    steps.push({ name, passed: true, ms: Date.now() - started, ...(detail ? { detail } : {}) });
  } catch (error) {
    steps.push({
      name,
      passed: false,
      ms: Date.now() - started,
      error: error instanceof Error ? error.message : String(error),
    });
  }
}

interface ListSearch {
  query?: string;
  before?: number;
  tagId?: string;
  flag?: EmailListFlag;
}

function list(session: ImapSession, folderPath: string, search: ListSearch = {}): Promise<ListedPage> {
  const criteria = { query: search.query, before: search.before, tagId: search.tagId, flag: search.flag };
  return Effect.runPromise(listMessages(session, { accountId: ACCOUNT_ID, folderPath }, criteria, listings));
}

function folders(session: ImapSession): Promise<FolderList> {
  return Effect.runPromise(listFolders(session, ACCOUNT_ID));
}

function requireMessage(messages: readonly ListedMessage[], subject: string): ListedMessage {
  const found = messages.find((message) => message.subject === subject);
  if (!found) throw new Error(`no message with subject "${subject}"`);
  return found;
}

function requireThread(threads: readonly EmailThreadSummary[], subject: string): EmailThreadSummary {
  const found = threads.find((thread) => thread.subject === subject);
  if (!found) throw new Error(`no thread with subject "${subject}"`);
  return found;
}

function refOf(message: ListedMessage): EmailMessageRef {
  return { folderPath: message.folderPath, uid: message.uid };
}

function roleOf(list: FolderList, path: string): EmailFolder["role"] | undefined {
  return list.folders.find((folder) => folder.path === path)?.role;
}

await step("add-account checks pass: IMAP login without Gmail extension, SMTP verify", async () => {
  const client = await Effect.runPromise(connectImap(access, false));
  const gmail = client.capabilities.has("X-GM-EXT-1");
  const capabilities = [...client.capabilities.keys()].join(" ");
  await Effect.runPromise(closeImap(client));
  assert.equal(gmail, false);
  await Effect.runPromise(verifySmtp(access));
  return `capabilities: ${capabilities}`;
});

await step("a wrong password is refused with the auth error", async () => {
  const imapError = await Effect.runPromise(Effect.flip(connectImap({ account, password: "wrong" }, false)));
  const smtpError = await Effect.runPromise(Effect.flip(verifySmtp({ account, password: "wrong" })));
  assert.equal(imapError.code, "auth");
  assert.equal(smtpError.code, "auth");
  return `imap ${imapError.code}, smtp ${smtpError.code}`;
});

const client = await Effect.runPromise(connectImap(access, false));
const session = imapSession(client, failureContext(account));
const inFolder: InFolder = (_folderPath, use) => use(session);
let inbox: ListedPage = { messages: [], next: null };
let threads: EmailThreadSummary[] = [];

await step("folder list has special-use roles, the hierarchy and counts", async () => {
  const listed = await folders(session);
  assert.equal(listed.delimiter, "/");
  assert.equal(roleOf(listed, "INBOX"), "inbox");
  assert.equal(roleOf(listed, "Sent"), "sent");
  assert.equal(roleOf(listed, "Drafts"), "drafts");
  assert.equal(roleOf(listed, "Archive"), "archive");
  assert.equal(roleOf(listed, "Trash"), "trash");
  assert.equal(roleOf(listed, "Junk"), "junk");
  assert.equal(roleOf(listed, "Clients"), null);
  const paid = listed.folders.find((folder) => folder.path === "Clients/Paid");
  assert.equal(paid?.parentPath, "Clients");
  assert.equal(paid?.name, "Paid");
  const inboxFolder = listed.folders.find((folder) => folder.path === "INBOX");
  const state = await folderState("INBOX");
  assert.equal(inboxFolder?.total, state.messages);
  assert.equal(inboxFolder?.unread, state.unread);
  assert.ok((inboxFolder?.total ?? 0) >= 40, "INBOX has about 40 messages");
  return listed.folders
    .map((folder) => `${folder.path}(${folder.role ?? "-"} ${folder.unread}/${folder.total})`)
    .join(", ");
});

await step("INBOX lists newest first, groups threads, and pages with before", async () => {
  inbox = await list(session, "INBOX");
  const state = await folderState("INBOX");
  assert.equal(inbox.messages.length, state.messages);
  const uids = inbox.messages.map((message) => message.uid);
  assert.deepEqual(
    uids,
    [...uids].sort((left, right) => right - left),
  );
  const senders = new Set(inbox.messages.map((message) => message.from.address));
  assert.ok(senders.size >= 12, `${senders.size} senders`);
  const times = inbox.messages.map((message) => message.at);
  assert.ok(Math.max(...times) - Math.min(...times) <= 10 * 24 * 3_600_000 + 60_000, "the INBOX spans 10 days");
  threads = summarizeThreads(ACCOUNT_ID, "INBOX", own, inbox.messages, []);
  assert.equal(requireThread(threads, "Q1 campaign brief").count, 3);
  assert.equal(requireThread(threads, "Office move on Friday").count, 3);
  assert.equal(requireThread(threads, "Invoice INV-2026-114").attachments, true);
  const newsletter = requireMessage(inbox.messages, "The Weekly Ledger: five numbers that moved this week");
  assert.match(newsletter.preview, /Five numbers/);
  const middle = inbox.messages[10]?.uid ?? 0;
  const older = await list(session, "INBOX", { before: middle });
  assert.ok(older.messages.length > 0);
  assert.ok(older.messages.every((message) => message.uid < middle));
  assert.equal(older.messages.length, inbox.messages.filter((message) => message.uid < middle).length);
  return `${inbox.messages.length} messages, ${threads.length} threads, ${senders.size} senders, page before ${middle}: ${older.messages.length}`;
});

await step("Sent lists the recipient and keeps the original sender", async () => {
  const alias = "office@northwind.test";
  const message = await Effect.runPromise(
    composeMessage(
      account,
      { from: USER, to: [alias, "guest@example.test"], cc: [], subject: "Guest list", text: "Welcome." },
      null,
      [],
      noTemplatePictures,
    ),
  );
  await Effect.runPromise(appendSent(session, "Sent", message.ownCopy));
  const sent = await list(session, "Sent");
  const summaries = summarizeThreads(ACCOUNT_ID, "Sent", { ...own, aliases: [alias] }, sent.messages, [], "Sent");
  assert.equal(requireThread(summaries, "Guest list").sentRecipient?.address, "guest@example.test");
  const proposal = requireThread(summaries, "Proposal for Nordpaper");
  assert.equal(proposal.from.address, USER);
  assert.deepEqual(proposal.sentRecipient, { name: "Sofia Lindqvist", address: "sofia@nordpaper.test" });
  assert.equal(requireThread(summaries, "Re: Q1 campaign brief").sentRecipient?.address, "jonas@fieldnotes.test");
  assert.equal(requireThread(threads, "Q1 campaign brief").sentRecipient, undefined);
  return `${summaries.length} Sent threads`;
});

await step("search by subject, sender, body, unread, starred and keyword", async () => {
  const bySubject = await list(session, "INBOX", { query: "INV-2026-114" });
  assert.deepEqual(
    bySubject.messages.map((message) => message.subject),
    ["Invoice INV-2026-114"],
  );
  const bySender = await list(session, "INBOX", { query: "kumo-design" });
  assert.ok(bySender.messages.length >= 3);
  assert.ok(bySender.messages.every((message) => message.from.address === "hana@kumo-design.test"));
  const byBody = await list(session, "INBOX", { query: "north star" });
  assert.equal(byBody.messages.length, 3);
  const state = await folderState("INBOX");
  const unread = await list(session, "INBOX", { flag: "unread" });
  assert.equal(unread.messages.length, state.unread);
  assert.ok(unread.messages.every((message) => !message.seen));
  const starred = await list(session, "INBOX", { flag: "starred" });
  assert.equal(starred.messages.length, state.flagged);
  assert.ok(starred.messages.every((message) => message.flagged));
  const tagged = requireMessage(inbox.messages, "Budget sign-off needed");
  await Effect.runPromise(
    session.withMailbox("INBOX", () =>
      session.call((current) => current.messageFlagsAdd([tagged.uid], ["finance"], { uid: true })),
    ),
  );
  const byTag = await list(session, "INBOX", { tagId: "finance" });
  assert.deepEqual(
    byTag.messages.map((message) => message.uid),
    [tagged.uid],
  );
  assert.deepEqual(byTag.messages[0]?.keywords, ["finance"]);
  return `subject 1, sender ${bySender.messages.length}, body ${byBody.messages.length}, unread ${unread.messages.length}, starred ${starred.messages.length}, tag 1`;
});

await step("read a thread with the reply from Sent and the reply draft", async () => {
  const q1 = await Effect.runPromise(
    readThread(
      inFolder,
      own,
      requireThread(threads, "Q1 campaign brief").refs,
      { sent: "Sent", drafts: "Drafts" },
      reads,
      {
        listedIds: null,
        empty: () => false,
      },
    ),
  );
  assert.equal(q1.reads.length, 4);
  const outgoing = q1.reads.filter((read) => read.message.outgoing);
  assert.equal(outgoing.length, 1);
  assert.equal(outgoing[0]?.message.ref.folderPath, "Sent");
  assert.ok(q1.reads.every((read) => read.message.text.length > 0));
  const contract = await Effect.runPromise(
    readThread(
      inFolder,
      own,
      requireThread(threads, "Contract draft for review").refs,
      { sent: "Sent", drafts: "Drafts" },
      reads,
      { listedIds: null, empty: () => false },
    ),
  );
  const drafts = contract.reads.filter((read) => read.message.draft);
  assert.equal(drafts.length, 1);
  assert.equal(contract.reads.length, 4);
  return `Q1 ${q1.reads.length} messages, contract ${contract.reads.length} with ${drafts.length} draft`;
});

await step("open the invoice and download its PDF", async () => {
  const thread = await Effect.runPromise(
    readThread(
      inFolder,
      own,
      requireThread(threads, "Invoice INV-2026-114").refs,
      { sent: "Sent", drafts: "Drafts" },
      reads,
      { listedIds: null, empty: () => false },
    ),
  );
  const message = thread.reads[0]?.message;
  assert.ok(message);
  assert.match(message.text, /Amount due: EUR 42\.00/);
  assert.equal(message.attachments.length, 1);
  const attachment = message.attachments[0];
  assert.ok(attachment);
  assert.equal(attachment.name, "INV-2026-114.pdf");
  assert.equal(attachment.type, "application/pdf");
  const part = attachment.part;
  assert.ok(part, "the attachment has a part number");
  const file = await Effect.runPromise(downloadAttachment(session, { accountId: ACCOUNT_ID, ref: message.ref, part }));
  const text = Buffer.from(file.bytes).toString("latin1");
  assert.equal(file.name, "INV-2026-114.pdf");
  assert.equal(file.type, "application/pdf");
  assert.ok(text.startsWith("%PDF-1.4"));
  assert.ok(text.trimEnd().endsWith("%%EOF"));
  return `part ${part}, ${file.bytes.byteLength} bytes`;
});

await step("open the HTML-only newsletter", async () => {
  const newsletter = requireMessage(inbox.messages, "The Weekly Ledger: five numbers that moved this week");
  const message = await Effect.runPromise(readOneMessage(session, refOf(newsletter), own));
  assert.ok(message);
  assert.match(message.html ?? "", /The Weekly Ledger/);
  assert.match(message.text, /Five numbers that moved/);
  return `${(message.html ?? "").length} html characters`;
});

await step("mark read and unread, star and unstar", async () => {
  const target = requireMessage(inbox.messages, "Color palette options");
  const ref = refOf(target);
  assert.equal(target.seen, false);
  await Effect.runPromise(setFlags(session, [ref], { seen: true, flagged: true }));
  const starred = await list(session, "INBOX", { flag: "starred" });
  assert.ok(starred.messages.some((message) => message.uid === ref.uid && message.seen));
  await Effect.runPromise(setFlags(session, [ref], { seen: false, flagged: false }));
  const unread = await list(session, "INBOX", { flag: "unread" });
  assert.ok(unread.messages.some((message) => message.uid === ref.uid && !message.flagged));
  const starredAfter = await list(session, "INBOX", { flag: "starred" });
  assert.ok(!starredAfter.messages.some((message) => message.uid === ref.uid));
  return `uid ${ref.uid}`;
});

await step("archive moves the message with a new UID", async () => {
  const target = requireMessage(inbox.messages, "Lunch next week?");
  const result = await Effect.runPromise(moveMessages(session, await folders(session), [refOf(target)], "Archive"));
  const moved = result.refs[0];
  assert.equal(moved?.folderPath, "Archive");
  const archive = await list(session, "Archive");
  assert.ok(archive.messages.some((message) => message.uid === moved?.uid && message.subject === "Lunch next week?"));
  const after = await list(session, "INBOX");
  assert.ok(!after.messages.some((message) => message.uid === target.uid));
  return `INBOX uid ${target.uid} -> Archive uid ${moved?.uid}`;
});

await step("delete a message from Trash", async () => {
  const trash = await list(session, "Trash");
  const target = trash.messages[0];
  assert.ok(target);
  await Effect.runPromise(removeDraft(session, refOf(target)));
  assert.equal((await folderState("Trash")).messages, trash.messages.length - 1);
  return `removed uid ${target.uid}`;
});

await step("create, rename and delete a folder", async () => {
  const created = await Effect.runPromise(createFolder(session, await folders(session), "Clients", "Leads"));
  assert.equal(created.id, "Clients/Leads");
  const renamed = await Effect.runPromise(renameFolder(session, await folders(session), "Clients/Leads", "Prospects"));
  assert.equal(renamed.to, "Clients/Prospects");
  const afterRename = await folders(session);
  assert.ok(afterRename.folders.some((folder) => folder.path === "Clients/Prospects"));
  assert.ok(!afterRename.folders.some((folder) => folder.path === "Clients/Leads"));
  await Effect.runPromise(deleteFolder(session, afterRename, "Clients/Prospects"));
  const afterDelete = await folders(session);
  assert.ok(!afterDelete.folders.some((folder) => folder.path.startsWith("Clients/Prospects")));
  return afterDelete.folders.map((folder) => folder.path).join(", ");
});

await step("save a draft, replace it, and save a reply draft", async () => {
  const before = (await folderState("Drafts")).messages;
  const base = {
    accountId: ACCOUNT_ID,
    from: USER,
    to: ["emma@northwind.test"],
    cc: [],
    subject: "Offsite budget",
    replyTo: null,
  };
  const first = await Effect.runPromise(
    writeDraft(session, account, "Drafts", { ...base, text: "First version.", replaces: null }),
  );
  const second = await Effect.runPromise(
    writeDraft(session, account, "Drafts", { ...base, text: "Second version.", replaces: first }),
  );
  assert.ok(second.uid > first.uid);
  const drafts = await list(session, "Drafts");
  const saved = drafts.messages.filter((message) => message.subject === "Offsite budget");
  assert.deepEqual(
    saved.map((message) => message.uid),
    [second.uid],
  );
  const savedDraft = await Effect.runPromise(readOneMessage(session, second, own));
  assert.match(savedDraft?.text ?? "", /Second version/);
  const invoice = requireMessage(inbox.messages, "Invoice INV-2026-114");
  const reply = await Effect.runPromise(
    writeDraft(session, account, "Drafts", {
      ...base,
      to: ["billing@cloudstack.test"],
      subject: "Re: Invoice INV-2026-114",
      text: "Paid today.",
      replyTo: refOf(invoice),
      replaces: null,
    }),
  );
  const headers = await Effect.runPromise(draftReplyHeaders(session, reply));
  assert.equal(headers?.inReplyTo, invoice.messageId);
  assert.equal((await folderState("Drafts")).messages, before + 2);
  return `draft uid ${first.uid} -> ${second.uid}, reply draft uid ${reply.uid}`;
});

const pool = new SmtpPool();

await step("send to self over SMTP, save in Sent, and receive it in INBOX", async () => {
  const subject = `Note to self ${Date.now()}`;
  const message = await Effect.runPromise(
    composeMessage(
      account,
      { from: USER, to: [USER], cc: [], subject, text: "Remember the budget call." },
      null,
      [],
      noTemplatePictures,
    ),
  );
  const sentBefore = (await folderState("Sent")).messages;
  await Effect.runPromise(pool.send(access, message));
  await Effect.runPromise(appendSent(session, "Sent", message.ownCopy));
  const inboxUid = await Effect.runPromise(findMessageUid(session, "INBOX", message.messageId));
  const sentUid = await Effect.runPromise(findMessageUid(session, "Sent", message.messageId));
  assert.ok(inboxUid !== null, "the message is in INBOX");
  assert.ok(sentUid !== null, "the message is in Sent");
  assert.equal((await folderState("Sent")).messages, sentBefore + 1);
  const sent = await list(session, "Sent");
  const summaries = summarizeThreads(ACCOUNT_ID, "Sent", own, sent.messages, [], "Sent");
  assert.equal(requireThread(summaries, subject).sentRecipient?.address, USER);
  const delivery = (await serverState()).smtpDeliveries.at(-1);
  assert.deepEqual(delivery?.recipients, [USER]);
  assert.equal(delivery?.deliveredToInbox, true);
  const received = await list(session, "INBOX");
  assert.equal(received.messages[0]?.subject, subject);
  return `INBOX uid ${inboxUid}, Sent uid ${sentUid}`;
});

await Effect.runPromise(pool.closeAll());
await Effect.runPromise(closeImap(client));

async function idlingSessions(): Promise<number> {
  return (await serverState()).sessions.filter((entry) => entry.idling && entry.selected === "INBOX").length;
}

await step("IDLE gets EXISTS when POST /deliver adds mail", async () => {
  const watcherClient = await Effect.runPromise(connectImap(access, true));
  try {
    const opened = await watcherClient.mailboxOpen("INBOX");
    const before = opened.exists;
    const exists = new Promise<number>((done) => watcherClient.on("exists", (update) => done(update.count)));
    const idling = watcherClient.idle();
    await waitFor("an idling INBOX session", async () => (await idlingSessions()) === 1, 10_000);
    await deliver("Fresh mail during IDLE");
    const count = await withTimeout(exists, 10_000, "the EXISTS update");
    assert.equal(count, before + 1);
    await Effect.runPromise(closeImap(watcherClient));
    await idling.catch(() => undefined);
    return `EXISTS ${before} -> ${count}`;
  } finally {
    watcherClient.close();
  }
});

await step("the OpenBot email watcher reports the new mail", async () => {
  await waitFor("no idling sessions", async () => (await idlingSessions()) === 0, 10_000);
  const arrivals: EmailArrival[] = [];
  let mailSignals = 0;
  const states: (string | null)[] = [];
  const watcher = new EmailWatcher({
    rules: () => [],
    domainRules: () => [],
    onMail: () => {
      mailSignals += 1;
    },
    wantsArrivals: () => true,
    onArrived: (found) => arrivals.push(...found),
    onState: (_accountId, error) => states.push(error),
    throttle: new EmailThrottle(),
  });
  await Effect.runPromise(watcher.restart([access]));
  try {
    await waitFor("the watcher to idle on INBOX", async () => (await idlingSessions()) === 1, WATCH_TIMEOUT_MS);
    await deliver("Fresh mail for the watcher");
    await waitFor(
      "the watcher arrival",
      () => arrivals.some((arrival) => arrival.subject === "Fresh mail for the watcher"),
      WATCH_TIMEOUT_MS,
    );
    const arrival = arrivals.find((entry) => entry.subject === "Fresh mail for the watcher");
    assert.equal(arrival?.folderPath, "INBOX");
    assert.equal(arrival?.from.address, "mia@harborline.test");
    assert.ok(states.includes(null));
    return `arrival uid ${arrival?.uid}, mail signals ${mailSignals}`;
  } finally {
    await Effect.runPromise(watcher.stop());
  }
});

const finalState = await serverState().catch(() => null);
await server.close();

mkdirSync(OUT, { recursive: true });
const passed = steps.filter((entry) => entry.passed).length;
const report = {
  ranAt: new Date().toISOString(),
  server: { host: server.host, imapPort: server.imapPort, smtpPort: server.smtpPort, controlPort: server.controlPort },
  summary: { passed, failed: steps.length - passed, total: steps.length },
  folders: finalState?.folders ?? [],
  steps,
};
writeFileSync(join(OUT, "report.json"), `${JSON.stringify(report, null, 2)}\n`);
for (const entry of steps)
  process.stdout.write(
    `${entry.passed ? "PASS" : "FAIL"} ${entry.name} (${entry.ms} ms)${entry.error ? `: ${entry.error}` : ""}\n`,
  );
process.stdout.write(`${passed}/${steps.length} passed, report: ${join(OUT, "report.json")}\n`);
process.exit(passed === steps.length ? 0 : 1);
