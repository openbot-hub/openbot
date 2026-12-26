import type { EmailDraftInput } from "@openbot/contracts/ipc";
import { Effect } from "effect";
import {
  type AppendResponseObject,
  type FetchMessageObject,
  type FetchQueryObject,
  ImapFlow,
  type MailboxObject,
  type MessageStructureObject,
} from "imapflow";
import { describe, expect, it, vi } from "vitest";
import type { StoredEmailAccount } from "./email-account-store";
import { writeDraft } from "./email-drafts";
import { failureContext, type ImapSession, imapSession } from "./email-imap";

const ACCOUNT: StoredEmailAccount = {
  id: "acct-1",
  name: "Alice",
  address: "alice@example.com",
  username: "alice@example.com",
  aliases: [],
  imap: { host: "imap.example.com", port: 993, security: "tls" },
  smtp: { host: "smtp.example.com", port: 465, security: "tls" },
};

const DRAFT_INPUT: EmailDraftInput = {
  accountId: "acct-1",
  from: "alice@example.com",
  to: ["bob@example.com"],
  cc: [],
  bcc: [],
  subject: "Quarterly report",
  text: "Updated plain text body",
  template: null,
  replyTo: null,
  replaces: { folderPath: "Drafts", uid: 41 },
};

function makeMessage(fields: Partial<FetchMessageObject> & { uid: number }): FetchMessageObject {
  return { seq: 1, ...fields };
}

function fakeSession(options: {
  messageId: string;
  inReplyTo?: string;
  references?: string;
  bodyStructure: MessageStructureObject;
  htmlBody?: Buffer;
  appendedUid?: number;
}) {
  const appended: Buffer[] = [];
  const deleted: number[][] = [];
  const client = new ImapFlow({ host: "imap.example.com", port: 993, secure: true, logger: false });
  const fetchOne = vi
    .spyOn(client, "fetchOne")
    .mockImplementation(async (_range, query: FetchQueryObject): Promise<FetchMessageObject | false> => {
      if (query.bodyParts) {
        return makeMessage({
          uid: 41,
          bodyParts: options.htmlBody ? new Map([["2", options.htmlBody]]) : new Map(),
        });
      }
      return makeMessage({
        uid: 41,
        envelope: {
          messageId: options.messageId,
          ...(options.inReplyTo ? { inReplyTo: options.inReplyTo } : {}),
        },
        headers: options.references ? Buffer.from(`References: ${options.references}\r\n\r\n`) : Buffer.alloc(0),
        bodyStructure: options.bodyStructure,
      });
    });
  vi.spyOn(client, "append").mockImplementation(async (_path, content): Promise<AppendResponseObject | false> => {
    appended.push(Buffer.isBuffer(content) ? content : Buffer.from(content));
    return { destination: "Drafts", uid: options.appendedUid ?? 42 };
  });
  vi.spyOn(client, "messageDelete").mockImplementation(async (uids): Promise<boolean> => {
    if (Array.isArray(uids)) deleted.push(uids);
    return true;
  });
  const base = imapSession(client, failureContext(ACCOUNT));
  const mailbox: MailboxObject = {
    path: "Drafts",
    delimiter: "/",
    flags: new Set(),
    permanentFlags: new Set(),
    mailboxId: "drafts",
    highestModseq: 1n,
    noModseq: false,
    uidValidity: 1n,
    uidNext: 43,
    exists: 1,
    readOnly: false,
  };
  const session: ImapSession = {
    client: base.client,
    context: base.context,
    call: base.call,
    withMailbox: (_path, use) => use(mailbox),
  };
  return { session, appended, deleted, fetchOne };
}

describe("writeDraft", () => {
  it("preserves text/html, Message-ID, and reply headers when replacing a multipart/alternative draft", async () => {
    const html = "<table><tr><td>Styled report</td></tr></table>";
    const bodyStructure: MessageStructureObject = {
      part: "",
      type: "multipart/alternative",
      childNodes: [
        { part: "1", type: "text/plain", encoding: "utf8", parameters: { charset: "utf-8" }, size: 40 },
        { part: "2", type: "text/html", encoding: "utf8", parameters: { charset: "utf-8" }, size: html.length },
      ],
    };
    const { session, appended, deleted } = fakeSession({
      messageId: "<draft-123@example.com>",
      inReplyTo: "<parent-1@example.com>",
      references: "<root-0@example.com> <parent-1@example.com>",
      bodyStructure,
      htmlBody: Buffer.from(html, "utf8"),
    });

    const ref = await Effect.runPromise(writeDraft(session, ACCOUNT, "Drafts", DRAFT_INPUT));

    expect(ref).toEqual({ folderPath: "Drafts", uid: 42 });
    expect(deleted).toEqual([[41]]);
    expect(appended).toHaveLength(1);
    const mime = appended[0]?.toString("utf8") ?? "";
    expect(mime).toContain("Message-ID: <draft-123@example.com>");
    expect(mime).toContain("In-Reply-To: <parent-1@example.com>");
    expect(mime).toContain("References: <root-0@example.com> <parent-1@example.com>");
    expect(mime).toContain("multipart/alternative");
    expect(mime).toContain("Updated plain text body");
    expect(mime).toContain("Styled report");
  });

  it("preserves Message-ID without adding text/html when replacing a plain-text draft", async () => {
    const bodyStructure: MessageStructureObject = {
      part: "1",
      type: "text/plain",
      encoding: "utf8",
      parameters: { charset: "utf-8" },
      size: 20,
    };
    const { session, appended, fetchOne } = fakeSession({
      messageId: "<plain-456@example.com>",
      bodyStructure,
    });

    await Effect.runPromise(writeDraft(session, ACCOUNT, "Drafts", DRAFT_INPUT));

    expect(fetchOne).toHaveBeenCalledTimes(1);
    const mime = appended[0]?.toString("utf8") ?? "";
    expect(mime).toContain("Message-ID: <plain-456@example.com>");
    expect(mime).not.toContain("text/html");
    expect(mime).toContain("Updated plain text body");
  });
});
