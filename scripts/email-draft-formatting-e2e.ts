import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { createServer, type TLSSocket } from "node:tls";
import { EMAIL_TEMPLATE_DESIGNS, type EmailMessage } from "@openbot/contracts/ipc";
import { Effect } from "effect";
import { editableDraft as editableOnPhone } from "../apps/mobile/src/features/email/compose/model/compose-reply";
import { editableDraft as editableOnDesktop } from "../packages/ui/src/features/email/email-model";
import { writeDraft } from "../src/main/email/email-drafts";
import { closeImap, connectImap, failureContext, imapSession } from "../src/main/email/email-imap";
import { mailHtml } from "../src/main/email/email-text";
import { type E2eStep, makeStep } from "./e2e-report";

const OUT = resolve(import.meta.dirname, "../.openbot-build/email-draft-formatting-e2e");
const DRAFTS = "Drafts";
const ORIGINAL_UID = 41;
const PLAIN_TEXT = "Hello Ada, the report is ready.";
const EDITED_TEXT = "Hello Ada, the report is finished.";

const FORMATTED = {
  table: '<table style="border:1px solid"><tr><td>Report</td></tr></table>',
  link: '<div dir="ltr">See <a href="https://example.test/report">the report</a></div>',
  bold: "<p>The report is <b>ready</b></p>",
  "inline style": '<div style="color:red">Hello Ada</div>',
  "line break inside a tag": '<div\r\n style="color:red">Hello Ada</div>',
  "unfinished tag": "<div>Hello Ada</div><table",
  picture: '<div dir="ltr"><img src="cid:logo" alt="Logo"></div>',
};
const UNFORMATTED = {
  "Gmail text": '<div dir="ltr">Hello Ada,<div><br></div><div>the report is ready.</div></div>',
  "Gmail signature":
    '<div dir="ltr">Hello<br clear="all"><br><span class="gmail_signature_prefix">-- </span><br><div dir="ltr" class="gmail_signature" data-smartmail="gmail_signature">Ada</div></div>',
  "whole document":
    '<!DOCTYPE html><html><head><meta charset="utf-8"></head><body><p>1 &lt; 2 and a &gt; b</p></body></html>',
};

interface StoredDraft {
  uid: number;
  text: string;
  html: string | null;
}

function literal(value: string): string {
  return `{${Buffer.byteLength(value)}}\r\n${value}`;
}

function textPartStructure(subtype: string, body: string): string {
  return `("TEXT" "${subtype}" ("CHARSET" "utf-8") NIL NIL "8BIT" ${Buffer.byteLength(body)} 1 NIL NIL NIL NIL)`;
}

function bodyStructure(draft: StoredDraft): string {
  if (draft.html === null) return textPartStructure("PLAIN", draft.text);
  const parts = `${textPartStructure("PLAIN", draft.text)}${textPartStructure("HTML", draft.html)}`;
  return `(${parts} "ALTERNATIVE" ("BOUNDARY" "b") NIL NIL NIL)`;
}

class DraftServer {
  drafts: StoredDraft[] = [];
  refusesBodies = false;
  #nextUid = 100;

  reset(html: string | null, refusesBodies = false): void {
    this.drafts = [{ uid: ORIGINAL_UID, text: PLAIN_TEXT, html }];
    this.refusesBodies = refusesBodies;
  }

  append(source: string): number {
    const uid = this.#nextUid++;
    const text = source.slice(source.indexOf("\r\n\r\n") + 4).trim();
    this.drafts.push({ uid, text, html: /text\/html/iu.test(source) ? source : null });
    return uid;
  }

  connect(socket: TLSSocket): void {
    let buffer = Buffer.alloc(0);
    let appending: { tag: string; bytes: number } | null = null;
    const write = (line: string) => socket.write(`${line}\r\n`);
    const answer = (line: string) => {
      const [tag = "", ...words] = line.split(" ");
      const isUid = words[0]?.toUpperCase() === "UID";
      const command = (isUid ? words[1] : words[0])?.toUpperCase();
      const done = (text = "OK done") => write(`${tag} ${text}`);
      if (command === "APPEND") {
        appending = { tag, bytes: Number(/\{(\d+)\+?\}$/u.exec(line)?.[1] ?? 0) };
        if (!line.endsWith("+}")) write("+ ready");
        return;
      }
      if (command === "CAPABILITY") write("* CAPABILITY IMAP4rev1 UIDPLUS SPECIAL-USE");
      if (command === "LIST") write(`* LIST (\\HasNoChildren \\Drafts) "/" "${DRAFTS}"`);
      if (command === "SELECT") {
        write(`* ${this.drafts.length} EXISTS`);
        write("* OK [UIDVALIDITY 1] valid");
        write("* OK [UIDNEXT 900] next");
        return done("OK [READ-WRITE] open");
      }
      if (command === "FETCH") {
        if (this.refusesBodies && /BODY\.PEEK\[\d/iu.test(line)) return done("NO not now");
        for (const [index, draft] of this.drafts.entries()) {
          if (Number(words[2]) !== draft.uid) continue;
          const items = [`UID ${draft.uid}`];
          if (/ENVELOPE/iu.test(line)) items.push("ENVELOPE (NIL NIL NIL NIL NIL NIL NIL NIL NIL NIL)");
          if (/BODYSTRUCTURE/iu.test(line)) items.push(`BODYSTRUCTURE ${bodyStructure(draft)}`);
          if (/HEADER\.FIELDS/iu.test(line))
            items.push(`BODY[HEADER.FIELDS (REFERENCES)] ${literal("References: <root@example.test>\r\n\r\n")}`);
          if (/BODY\.PEEK\[2\]/iu.test(line) && draft.html !== null) items.push(`BODY[2] ${literal(draft.html)}`);
          write(`* ${index + 1} FETCH (${items.join(" ")})`);
        }
      }
      if (command === "STORE" && /\\Deleted/u.test(line)) return done();
      if (command === "EXPUNGE") {
        const index = this.drafts.findIndex((draft) => draft.uid === Number(words[2]));
        if (index >= 0) {
          this.drafts.splice(index, 1);
          write(`* ${index + 1} EXPUNGE`);
        }
      }
      if (command === "LOGOUT") write("* BYE");
      done();
      if (command === "LOGOUT") socket.end();
    };
    write("* OK ready");
    socket.on("error", () => undefined);
    socket.on("data", (chunk: Buffer) => {
      buffer = Buffer.concat([buffer, chunk]);
      for (;;) {
        if (appending) {
          if (buffer.length < appending.bytes + 2) return;
          const uid = this.append(buffer.subarray(0, appending.bytes).toString("utf8"));
          buffer = buffer.subarray(appending.bytes + 2);
          write(`* ${this.drafts.length} EXISTS`);
          write(`${appending.tag} OK [APPENDUID 1 ${uid}] saved`);
          appending = null;
          continue;
        }
        const end = buffer.indexOf("\r\n");
        if (end < 0) return;
        const line = buffer.subarray(0, end).toString("utf8");
        buffer = buffer.subarray(end + 2);
        answer(line);
      }
    });
  }
}

const scratch = await mkdtemp(join(tmpdir(), "openbot-email-draft-formatting-"));
const keyPath = join(scratch, "key.pem");
const certPath = join(scratch, "cert.pem");
execFileSync(
  "openssl",
  `req -x509 -newkey rsa:2048 -nodes -keyout ${keyPath} -out ${certPath} -days 1 -subj /CN=127.0.0.1`.split(" "),
  { stdio: "ignore" },
);
const mail = new DraftServer();
const listener = createServer({ key: readFileSync(keyPath), cert: readFileSync(certPath) }, (socket) =>
  mail.connect(socket),
);
await new Promise<void>((ready) => listener.listen(0, "127.0.0.1", ready));
const address = listener.address();
assert.ok(address && typeof address === "object");
const server = { host: "127.0.0.1", port: address.port, security: "tls" as const };
const account = {
  id: "draft-formatting-e2e",
  address: "me@northwind.test",
  name: "Me",
  hue: 210,
  username: "me",
  imap: server,
  smtp: server,
  providerId: null,
  savesSent: true,
  aliases: [],
  aliasesFound: true,
  catchAll: false,
};

async function save(texts: readonly string[]): Promise<StoredDraft[]> {
  await Effect.runPromise(
    Effect.gen(function* () {
      const client = yield* connectImap({ account, password: "draft-password" }, false);
      const session = imapSession(client, failureContext(account));
      let replaces = { folderPath: DRAFTS, uid: ORIGINAL_UID };
      for (const text of texts)
        replaces = yield* writeDraft(session, account, DRAFTS, {
          accountId: account.id,
          from: account.address,
          to: ["ada@example.test"],
          cc: [],
          subject: "Report",
          text,
          replyTo: null,
          replaces,
        });
      yield* closeImap(client);
    }),
  );
  return mail.drafts;
}

function draftMessage(fields: Partial<EmailMessage>): EmailMessage {
  return {
    ref: { folderPath: DRAFTS, uid: ORIGINAL_UID },
    from: { name: "Me", address: account.address },
    to: [],
    cc: [],
    subject: "Report",
    at: new Date(0).toISOString(),
    text: PLAIN_TEXT,
    truncated: false,
    unread: false,
    starred: false,
    outgoing: true,
    attachments: [],
    draft: true,
    ...fields,
  };
}

function editable(fields: Partial<EmailMessage>): { desktop: boolean; phone: boolean } {
  const message = draftMessage(fields);
  return { desktop: editableOnDesktop(message) !== undefined, phone: editableOnPhone(message) !== undefined };
}

const steps: E2eStep[] = [];
const step = makeStep(steps, { deadlineMs: 20_000 });
let passed = false;
try {
  for (const [name, html] of Object.entries(FORMATTED)) {
    await step(`a save keeps the original draft with formatting: ${name}`, async () => {
      mail.reset(html);
      const drafts = await save([EDITED_TEXT]);
      assert.deepEqual(drafts[0], { uid: ORIGINAL_UID, text: PLAIN_TEXT, html });
      assert.deepEqual(
        drafts.slice(1).map(({ text }) => text),
        [EDITED_TEXT],
      );
    });
    await step(`the desktop and the phone do not change it: ${name}`, async () => {
      assert.deepEqual(editable({ html: mailHtml(html) ?? "" }), { desktop: false, phone: false });
    });
  }
  for (const [name, html] of Object.entries(UNFORMATTED)) {
    await step(`a save replaces a draft with no formatting: ${name}`, async () => {
      mail.reset(html);
      assert.deepEqual(
        (await save([EDITED_TEXT])).map(({ text }) => text),
        [EDITED_TEXT],
      );
    });
    await step(`the desktop and the phone can change it: ${name}`, async () => {
      assert.deepEqual(editable({ html: mailHtml(html) ?? "" }), { desktop: true, phone: true });
    });
  }
  await step("a save replaces a draft with text only", async () => {
    mail.reset(null);
    assert.deepEqual(
      (await save([EDITED_TEXT])).map(({ text }) => text),
      [EDITED_TEXT],
    );
    assert.deepEqual(editable({}), { desktop: true, phone: true });
  });
  await step("many saves keep the original and one text copy", async () => {
    mail.reset(FORMATTED.table);
    const drafts = await save(["One", "Two", "Three"]);
    assert.deepEqual(
      drafts.map(({ text }) => text),
      [PLAIN_TEXT, "Three"],
    );
  });
  await step("a failed read of the HTML keeps the original", async () => {
    mail.reset(UNFORMATTED["Gmail text"], true);
    assert.equal((await save([EDITED_TEXT]))[0]?.uid, ORIGINAL_UID);
  });
  await step("an OpenBot template draft cannot be changed as text", async () => {
    const template = { design: EMAIL_TEMPLATE_DESIGNS[0], color: "#336699", logo: null, picture: null };
    assert.deepEqual(editable({ template }), { desktop: false, phone: false });
  });
  await step("a long unfinished tag sequence is checked in time", async () => {
    const started = performance.now();
    editable({ html: '<a "'.repeat(75_000) });
    editable({ html: "<a ".repeat(100_000) });
    editable({ html: `<div ${"a".repeat(299_000)}` });
    const ms = Math.round(performance.now() - started);
    assert.ok(ms < 2_000, `${ms} ms`);
    return { ms };
  });
  passed = true;
} finally {
  listener.close();
  await rm(scratch, { recursive: true, force: true });
  mkdirSync(OUT, { recursive: true });
  writeFileSync(join(OUT, "report.json"), `${JSON.stringify({ passed, steps }, null, 2)}\n`);
  process.stdout.write(`report: ${join(OUT, "report.json")}\n`);
}
