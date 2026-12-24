import type { EmailMessageRef, EmailOwner } from "@openbot/contracts/ipc";
import { Effect } from "effect";
import { existingArchiveFolder, refsByFolder } from "./email-apply";
import { emailError } from "./email-errors";
import { type FolderList, folderWithRole } from "./email-folders";
import type { ImapSession } from "./email-imap";
import { fetchForGrouping, type GroupingRow } from "./email-list";
import type { EmailConversationRefs } from "./email-operations";
import { messagesGroupedWith } from "./email-threads";

const CONVERSATION_MESSAGES = 1_000;

function identity({ emailId, message }: GroupingRow): string {
  return emailId ?? message.messageId ?? `${message.folderPath}\n${message.uid}`;
}

const listedRows = Effect.fn("EmailGmail.listed")(function* (session: ImapSession, refs: readonly EmailMessageRef[]) {
  const rows: GroupingRow[] = [];
  for (const [folderPath, uids] of refsByFolder(refs))
    rows.push(
      ...(yield* session.withMailbox(folderPath, () =>
        Effect.andThen(
          session.call((client) => client.noop()),
          fetchForGrouping(session, folderPath, uids),
        ),
      )),
    );
  return rows;
});

const threadRows = Effect.fn("EmailGmail.thread")(function* (
  session: ImapSession,
  folderPath: string,
  threadIds: ReadonlySet<string>,
) {
  return yield* session.withMailbox(folderPath, () =>
    Effect.gen(function* () {
      yield* session.call((client) => client.noop());
      const uids = new Set<number>();
      for (const threadId of threadIds) {
        const matched = yield* session.call((client) => client.search({ threadId }, { uid: true }));
        if (matched === false) return yield* Effect.fail(emailError("server"));
        for (const uid of matched ?? []) uids.add(uid);
      }
      const newest = [...uids].sort((left, right) => right - left);
      const rows = yield* fetchForGrouping(session, folderPath, newest.slice(0, CONVERSATION_MESSAGES));
      return { rows, older: newest.slice(CONVERSATION_MESSAGES) };
    }),
  );
});

function foldersToClear(session: ImapSession, list: FolderList, refs: readonly EmailMessageRef[], inbox: string) {
  const archive = existingArchiveFolder(session, list)?.path;
  const labels = list.folders.filter((folder) => folder.role === null && folder.path !== archive);
  const used = new Set(refs.map((ref) => ref.folderPath));
  return [inbox, ...labels.map((folder) => folder.path).filter((path) => used.has(path) && path !== inbox)];
}

export const gmailConversationRefs = Effect.fn("EmailGmail.conversationRefs")(function* (
  session: ImapSession,
  list: FolderList,
  refs: readonly EmailMessageRef[],
  owner: EmailOwner,
) {
  const listed = yield* listedRows(session, refs);
  if (listed.length === 0) return yield* emailError("missing");
  const listedIds = new Set(listed.map(identity));
  const listedPlaces = refsByFolder(refs);
  const threadIds = new Set(listed.flatMap((row) => (row.threadId ? [row.threadId] : [])));
  const inbox = folderWithRole(list, "inbox")?.path ?? "INBOX";
  const unlistedIds = new Set<string>();
  const found: EmailConversationRefs = { joined: [], unlisted: 0, separate: [] };
  for (const folderPath of foldersToClear(session, list, refs, inbox)) {
    const { rows, older } = yield* threadRows(session, folderPath, threadIds);
    const present = new Set(rows.map(identity));
    const compared = [...rows, ...listed.filter((row) => !present.has(identity(row)))];
    const grouped = messagesGroupedWith(
      compared.map((row) => row.message).sort((left, right) => right.at - left.at || right.uid - left.uid),
      owner,
      new Set(compared.filter((row) => listedIds.has(identity(row))).map((row) => row.message)),
    );
    for (const row of rows) {
      const { uid } = row.message;
      if (listedPlaces.get(folderPath)?.includes(uid)) continue;
      if (grouped.has(row.message)) {
        found.joined.push({ folderPath, uid });
        if (!listedIds.has(identity(row))) unlistedIds.add(identity(row));
      } else if (folderPath === inbox) found.separate.push({ folderPath, uid });
    }
    if (folderPath === inbox) found.separate.push(...older.map((uid) => ({ folderPath, uid })));
  }
  return { ...found, unlisted: unlistedIds.size };
});
