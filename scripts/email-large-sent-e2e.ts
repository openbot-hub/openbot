import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { createServer, type Server, type TLSSocket } from "node:tls";
import { redactPostText } from "@openbot/logging";
import { Effect } from "effect";
import { AgentEmailTools } from "../src/backend/agent/email-tool";
import { EmailAccountStore, type StoredEmailAccount } from "../src/main/email/email-account-store";
import type { EmailService } from "../src/main/email/email-operations";
import { createEmailService } from "../src/main/email/email-service";
import type { SecretStorageCipher } from "../src/main/secret-storage-cipher";

const OUT = resolve(import.meta.dirname, "../.openbot-build/email-large-sent-e2e");
const OWNER = "anna@example.test";
const SENDER = "jan@example.test";
const PASSWORD = "large-sent-e2e-password-5d1c";
const SENT = "[Gmail]/Sent Mail";
const DRAFTS = "[Gmail]/Drafts";
const THREAD_ID = "1786543210987654321";
const GMAIL_READ_LIMIT_MS = 20_000;
const PLAIN_READ_LIMIT_MS = 50_000;

const cipher: SecretStorageCipher = {
  canPersist: () => true,
  encrypt: (value) => Buffer.from(value, "utf8").reverse(),
  decrypt: (value) => Buffer.from(value).reverse().toString("utf8"),
};

interface FakeMessage {
  uid: number;
  threadId: string;
  raw: string;
  from: string;
  to: string;
  subject: string;
  messageId: string;
  inReplyTo: string | null;
  date: string;
}

interface Step {
  name: string;
  passed: boolean;
  ms: number;
  error?: string;
  detail?: unknown;
}

function message(input: Omit<FakeMessage, "raw">): FakeMessage {
  const headers = [
    `From: ${input.from}`,
    `To: ${input.to}`,
    `Subject: ${input.subject}`,
    `Message-ID: ${input.messageId}`,
    ...(input.inReplyTo ? [`In-Reply-To: ${input.inReplyTo}`, `References: ${input.inReplyTo}`] : []),
    `Date: ${input.date}`,
    "Content-Type: text/plain; charset=utf-8",
  ];
  return { ...input, raw: `${headers.join("\r\n")}\r\n\r\n${input.subject} body text.\r\n` };
}

const INCOMING = message({
  uid: 11,
  threadId: THREAD_ID,
  from: SENDER,
  to: OWNER,
  subject: "Quarterly plan",
  messageId: "<plan-1@example.test>",
  inReplyTo: null,
  date: "Mon, 14 Dec 2026 09:00:00 +0000",
});

const OWN_REPLY = message({
  uid: 21,
  threadId: THREAD_ID,
  from: OWNER,
  to: SENDER,
  subject: "Re: Quarterly plan",
  messageId: "<plan-2@example.test>",
  inReplyTo: "<plan-1@example.test>",
  date: "Mon, 14 Dec 2026 10:00:00 +0000",
});

const FOLDERS: Record<string, FakeMessage[]> = { INBOX: [INCOMING], [SENT]: [OWN_REPLY], [DRAFTS]: [] };
const FOLDER_FLAGS: Record<string, string> = { INBOX: "", [SENT]: "\\Sent", [DRAFTS]: "\\Drafts" };

function selfSignedCertificate(directory: string): { key: Buffer; cert: Buffer } {
  const keyPath = join(directory, "key.pem");
  const certPath = join(directory, "cert.pem");
  execFileSync(
    "openssl",
    [
      "req",
      "-x509",
      "-newkey",
      "rsa:2048",
      "-nodes",
      "-keyout",
      keyPath,
      "-out",
      certPath,
      "-days",
      "1",
      "-subj",
      "/CN=127.0.0.1",
    ],
    { stdio: "ignore" },
  );
  return { key: readFileSync(keyPath), cert: readFileSync(certPath) };
}

function quoted(value: string | null): string {
  return value === null ? "NIL" : `"${value.replace(/["\\]/gu, (match) => `\\${match}`)}"`;
}

function addressList(address: string): string {
  const [mailbox, host] = address.split("@");
  return `((NIL NIL ${quoted(mailbox ?? "")} ${quoted(host ?? "")}))`;
}

function envelope(item: FakeMessage): string {
  return `(${[
    quoted(item.date),
    quoted(item.subject),
    addressList(item.from),
    addressList(item.from),
    addressList(item.from),
    addressList(item.to),
    "NIL",
    "NIL",
    quoted(item.inReplyTo),
    quoted(item.messageId),
  ].join(" ")})`;
}

function bodyOf(item: FakeMessage): string {
  return item.raw.slice(item.raw.indexOf("\r\n\r\n") + 4);
}

function headerFields(item: FakeMessage, names: readonly string[]): string {
  const wanted = new Set(names.map((name) => name.toLowerCase()));
  const lines = item.raw
    .slice(0, item.raw.indexOf("\r\n\r\n"))
    .split("\r\n")
    .filter((line) => wanted.has(line.slice(0, line.indexOf(":")).toLowerCase()));
  return `${lines.join("\r\n")}\r\n\r\n`;
}

function literal(text: string): string {
  return `{${Buffer.byteLength(text)}}\r\n${text}`;
}

function inSet(set: string, value: number, highest: number): boolean {
  return set.split(",").some((part) => {
    const [startText, endText] = part.split(":");
    const start = startText === "*" ? highest : Number(startText);
    const end = endText === undefined ? start : endText === "*" ? highest : Number(endText);
    return value >= Math.min(start, end) && value <= Math.max(start, end);
  });
}

function fetchItems(item: FakeMessage, seq: number, query: string): string {
  const upper = query.toUpperCase();
  const parts = [`UID ${item.uid}`];
  if (upper.includes("FLAGS")) parts.push("FLAGS (\\Seen)");
  if (upper.includes("INTERNALDATE")) parts.push(`INTERNALDATE "14-Dec-2026 09:00:00 +0000"`);
  if (upper.includes("RFC822.SIZE")) parts.push(`RFC822.SIZE ${Buffer.byteLength(item.raw)}`);
  if (upper.includes("ENVELOPE")) parts.push(`ENVELOPE ${envelope(item)}`);
  if (upper.includes("BODYSTRUCTURE")) {
    const body = bodyOf(item);
    parts.push(
      `BODYSTRUCTURE ("TEXT" "PLAIN" ("CHARSET" "utf-8") NIL NIL "7BIT" ${Buffer.byteLength(body)} 1 NIL NIL NIL NIL)`,
    );
  }
  if (upper.includes("X-GM-THRID")) parts.push(`X-GM-THRID ${item.threadId}`);
  if (upper.includes("X-GM-MSGID")) parts.push(`X-GM-MSGID ${item.uid}000`);
  const fields = /BODY\.PEEK\[HEADER\.FIELDS \(([^)]*)\)\]/iu.exec(query);
  if (fields?.[1]) {
    const names = fields[1].split(/\s+/u).filter(Boolean);
    parts.push(`BODY[HEADER.FIELDS (${names.join(" ")})] ${literal(headerFields(item, names))}`);
  }
  if (/BODY\.PEEK\[\](<\d+\.\d+>)?/iu.test(query)) parts.push(`BODY[]<0> ${literal(item.raw)}`);
  if (/BODY\.PEEK\[1\]/iu.test(query)) parts.push(`BODY[1]<0> ${literal(bodyOf(item))}`);
  return `* ${seq} FETCH (${parts.join(" ")})`;
}

interface FakeImap {
  server: Server;
  port: number;
  commands: string[];
}

function startFakeImap(credentials: { key: Buffer; cert: Buffer }, gmail: boolean): Promise<FakeImap> {
  const commands: string[] = [];
  const server = createServer(credentials, (socket: TLSSocket) => {
    let selected: string | null = null;
    let buffer = "";
    let idleTag: string | null = null;
    const send = (line: string) => {
      if (!socket.destroyed) socket.write(`${line}\r\n`);
    };
    const capabilities = `IMAP4rev1 IDLE UIDPLUS SPECIAL-USE ID ENABLE NAMESPACE${gmail ? " X-GM-EXT-1" : ""}`;
    send(`* OK [CAPABILITY ${capabilities}] fake ready`);
    const handle = (line: string) => {
      if (idleTag !== null) {
        if (line.trim().toUpperCase() === "DONE") send(`${idleTag} OK idle done`);
        idleTag = null;
        return;
      }
      const match = /^(\S+)\s+(UID\s+)?(\S+)\s*(.*)$/iu.exec(line);
      if (!match) return;
      const [, tag = "", uidPrefix, verbText = "", args = ""] = match;
      const verb = verbText.toUpperCase();
      const byUid = uidPrefix !== undefined;
      commands.push(`${selected ?? "-"} ${byUid ? "UID " : ""}${verb} ${args}`.trim());
      const folder = selected === null ? [] : (FOLDERS[selected] ?? []);
      if (verb === "CAPABILITY") {
        send(`* CAPABILITY ${capabilities}`);
        send(`${tag} OK done`);
      } else if (verb === "LOGIN") send(`${tag} OK [CAPABILITY ${capabilities}] logged in`);
      else if (verb === "ID") {
        send("* ID NIL");
        send(`${tag} OK done`);
      } else if (verb === "NAMESPACE") {
        send('* NAMESPACE (("" "/")) NIL NIL');
        send(`${tag} OK done`);
      } else if (verb === "LIST" || verb === "LSUB" || verb === "XLIST") {
        for (const [path, flag] of Object.entries(FOLDER_FLAGS))
          send(`* ${verb} (\\HasNoChildren${flag ? ` ${flag}` : ""}) "/" ${quoted(path)}`);
        send(`${tag} OK done`);
      } else if (verb === "STATUS") {
        const path = /^"((?:[^"\\]|\\.)*)"|^(\S+)/u.exec(args);
        const name = (path?.[1] ?? path?.[2] ?? "").replace(/\\(.)/gu, "$1");
        const items = FOLDERS[name] ?? [];
        const next = (items.at(-1)?.uid ?? 0) + 1;
        send(`* STATUS ${quoted(name)} (MESSAGES ${items.length} UIDNEXT ${next} UIDVALIDITY 7 UNSEEN 0)`);
        send(`${tag} OK done`);
      } else if (verb === "SELECT" || verb === "EXAMINE") {
        const path = /^"((?:[^"\\]|\\.)*)"|^(\S+)/u.exec(args);
        selected = (path?.[1] ?? path?.[2] ?? "").replace(/\\(.)/gu, "$1");
        const items = FOLDERS[selected] ?? [];
        send("* FLAGS (\\Answered \\Flagged \\Deleted \\Seen \\Draft)");
        send(`* ${items.length} EXISTS`);
        send("* OK [UIDVALIDITY 7] ok");
        send(`* OK [UIDNEXT ${(items.at(-1)?.uid ?? 0) + 1}] ok`);
        send(`${tag} OK [${verb === "SELECT" ? "READ-WRITE" : "READ-ONLY"}] selected`);
      } else if (verb === "FETCH") {
        const [set = "", ...rest] = args.split(" ");
        const query = rest.join(" ");
        const highest = byUid ? (folder.at(-1)?.uid ?? 0) : folder.length;
        folder.forEach((item, index) => {
          if (inSet(set, byUid ? item.uid : index + 1, highest)) send(fetchItems(item, index + 1, query));
        });
        send(`${tag} OK fetched`);
      } else if (verb === "SEARCH") {
        const upper = args.toUpperCase();
        if (upper.includes("HEADER") && selected !== "INBOX") return;
        const thread = /X-GM-THRID\s+(\d+)/iu.exec(args)?.[1];
        const values = [...args.matchAll(/"([^"]+)"/gu)].map((found) => found[1] ?? "");
        const hits = folder.filter((item) => {
          if (thread) return item.threadId === thread;
          if (upper.includes("HEADER")) return values.some((value) => item.raw.includes(value));
          return true;
        });
        send(`* SEARCH${hits.map((item) => ` ${byUid ? item.uid : folder.indexOf(item) + 1}`).join("")}`);
        send(`${tag} OK searched`);
      } else if (verb === "IDLE") {
        idleTag = tag;
        send("+ idling");
      } else if (verb === "LOGOUT") {
        send("* BYE bye");
        send(`${tag} OK bye`);
        socket.end();
      } else if (verb === "COMPRESS" || verb === "STARTTLS") send(`${tag} NO not here`);
      else if (verb === "CLOSE" || verb === "UNSELECT") {
        selected = null;
        send(`${tag} OK done`);
      } else send(`${tag} OK done`);
    };
    socket.on("data", (chunk) => {
      buffer += chunk.toString("utf8");
      let end = buffer.indexOf("\r\n");
      while (end >= 0) {
        const line = buffer.slice(0, end);
        buffer = buffer.slice(end + 2);
        handle(line);
        end = buffer.indexOf("\r\n");
      }
    });
    socket.on("error", () => undefined);
  });
  return new Promise((ready) =>
    server.listen(0, "127.0.0.1", () => {
      const address = server.address();
      ready({ server, port: typeof address === "object" && address ? address.port : 0, commands });
    }),
  );
}

function account(port: number, id: string): StoredEmailAccount {
  const server = { host: "127.0.0.1", port, security: "tls" as const };
  return {
    id,
    address: OWNER,
    name: "Anna Kowalska",
    hue: 210,
    username: OWNER,
    imap: server,
    smtp: { ...server, port: 1 },
    providerId: null,
    savesSent: true,
    aliases: [],
    aliasesFound: true,
    catchAll: false,
  };
}

async function makeService(directory: string, port: number, id: string): Promise<EmailService> {
  const store = new EmailAccountStore({ path: join(directory, "email-accounts.json"), cipher });
  await Effect.runPromise(store.load());
  const added = await Effect.runPromise(store.add(account(port, id), PASSWORD));
  assert.notEqual(typeof added, "string", "the test account was not saved");
  const service = createEmailService({
    directory,
    cipher,
    onChanged: () => {},
    onTemplatesChanged: () => {},
    onSyncChanged: () => {},
    generateText: () => Effect.succeed(""),
    drafts: { read: () => Effect.succeed(null), discard: () => Effect.void },
  });
  await Effect.runPromise(service.setSettings({ enabled: true }));
  return service;
}

interface ToolAnswer {
  success: boolean;
  contentItems: readonly { type: string; text?: string }[];
}

interface ReadConversation {
  id: string;
  error?: string;
  messages?: { from: string; sentByMailbox?: boolean }[];
}

interface ToolArgs {
  ids?: string[];
}

interface ToolJson {
  text: string;
  ids: string[];
  conversations: ReadConversation[];
}

async function callTool(tools: AgentEmailTools, workspace: string, tool: string, args: ToolArgs): Promise<ToolJson> {
  const context = {
    workspacePath: () => workspace,
    redact: redactPostText,
    agentId: "agent-1",
    turnId: "turn-1",
    requestedByAdministrator: () => true,
  };
  const answer: ToolAnswer = await Effect.runPromise(tools.handle(tool, args, context));
  const text = answer.contentItems[0]?.text ?? "";
  assert.ok(answer.success, `${tool} failed: ${text}`);
  const parsed = JSON.parse(text);
  return {
    text,
    ids: conversationIds(parsed),
    conversations: Array.isArray(parsed.conversations) ? parsed.conversations : [],
  };
}

function conversationIds(found: unknown): string[] {
  const ids: string[] = [];
  const visit = (value: unknown) => {
    if (Array.isArray(value)) for (const entry of value) visit(entry);
    else if (value && typeof value === "object") {
      for (const [key, entry] of Object.entries(value)) {
        if (key === "id" && typeof entry === "string") ids.push(entry);
        else visit(entry);
      }
    }
  };
  visit(found);
  return ids;
}

async function readFirst(tools: AgentEmailTools, workspace: string): Promise<{ ms: number; read: ReadConversation }> {
  const found = await callTool(tools, workspace, "email_find", {});
  const [id] = found.ids;
  assert.ok(id, `email_find returned no conversation: ${found.text}`);
  const started = performance.now();
  const answer = await callTool(tools, workspace, "email_read", { ids: [id] });
  const ms = Math.round(performance.now() - started);
  const [read] = answer.conversations;
  assert.ok(read, `email_read returned no conversation: ${answer.text}`);
  return { ms, read };
}

const steps: Step[] = [];

async function step(name: string, run: () => Promise<unknown>): Promise<void> {
  const started = performance.now();
  try {
    const detail = await run();
    steps.push({ name, passed: true, ms: Math.round(performance.now() - started), detail });
    process.stdout.write(`PASS ${name}\n`);
  } catch (error) {
    const text = error instanceof Error ? error.message : String(error);
    steps.push({ name, passed: false, ms: Math.round(performance.now() - started), error: text });
    process.stdout.write(`FAIL ${name}: ${text}\n`);
  }
}

await rm(OUT, { recursive: true, force: true });
await mkdir(OUT, { recursive: true });
const scratch = await mkdtemp(join(tmpdir(), "email-large-sent-"));
const credentials = selfSignedCertificate(scratch);
const gmailImap = await startFakeImap(credentials, true);
const plainImap = await startFakeImap(credentials, false);
await mkdir(join(scratch, "gmail"), { recursive: true });
await mkdir(join(scratch, "plain"), { recursive: true });
const gmail = await makeService(join(scratch, "gmail"), gmailImap.port, "gmail-e2e");
const plain = await makeService(join(scratch, "plain"), plainImap.port, "plain-e2e");
const gmailTools = new AgentEmailTools(() => gmail);
const plainTools = new AgentEmailTools(() => plain);

await step("Gmail: email_read shows the conversation with the reply from Sent", async () => {
  const { ms, read } = await readFirst(gmailTools, scratch);
  assert.equal(read.error, undefined, `email_read failed: ${read.error}`);
  assert.equal(read.messages?.length, 2, `expected 2 messages: ${JSON.stringify(read)}`);
  assert.ok(
    read.messages?.some((entry) => entry.sentByMailbox),
    "the reply from Sent is missing",
  );
  assert.ok(ms < GMAIL_READ_LIMIT_MS, `email_read took ${ms} ms`);
  return { ms, messages: read.messages };
});

await step("Gmail: the reply search uses the thread ID, not a header search in Sent", async () => {
  const sentSearches = gmailImap.commands.filter((command) => command.startsWith(`${SENT} UID SEARCH`));
  assert.ok(sentSearches.length > 0, "no reply search in Sent");
  assert.ok(
    sentSearches.every((command) => command.includes("X-GM-THRID") && !command.toUpperCase().includes("HEADER")),
    `a header search went to Sent: ${sentSearches.join(" | ")}`,
  );
  return sentSearches;
});

await step("Other server: email_read shows the conversation when the Sent search does not answer", async () => {
  const { ms, read } = await readFirst(plainTools, scratch);
  assert.equal(read.error, undefined, `email_read failed: ${read.error}`);
  assert.equal(read.messages?.length, 1, `expected the incoming message only: ${JSON.stringify(read)}`);
  assert.ok(ms < PLAIN_READ_LIMIT_MS, `email_read took ${ms} ms`);
  const overview = await Effect.runPromise(plain.overview());
  const mailbox = overview.accounts.find((entry) => entry.id === "plain-e2e");
  assert.equal(mailbox?.state, "ok", `the mailbox shows an error after the read: ${mailbox?.errorCode}`);
  return { ms, messages: read.messages, state: mailbox?.state };
});

await step("Other server: a read that needs the replies still fails when the Sent search does not answer", async () => {
  const page = await Effect.runPromise(plain.list({ accountId: "plain-e2e", folderPath: "INBOX" }));
  const refs = page.threads[0]?.refs;
  assert.ok(refs, "the inbox has no conversation");
  const result = await Effect.runPromise(
    Effect.result(plain.thread({ accountId: "plain-e2e", refs, drafts: true }, true)),
  );
  assert.equal(result._tag, "Failure", "the read that needs the replies did not fail");
  assert.equal(result._tag === "Failure" ? result.failure.code : null, "timeout");
  return { code: result._tag === "Failure" ? result.failure.code : null };
});

await writeFile(
  join(OUT, "report.json"),
  `${JSON.stringify({ steps, gmailCommands: gmailImap.commands, plainCommands: plainImap.commands }, null, 2)}\n`,
);
await Promise.allSettled([gmail.dispose(), plain.dispose()]);
gmailImap.server.close();
plainImap.server.close();
await rm(scratch, { recursive: true, force: true });
const failed = steps.filter((entry) => !entry.passed);
process.stdout.write(`${steps.length - failed.length}/${steps.length} passed. Report: ${join(OUT, "report.json")}\n`);
process.exit(failed.length === 0 ? 0 : 1);
