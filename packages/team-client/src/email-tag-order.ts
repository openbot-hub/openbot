import { EMAIL_LIMITS, type EmailThreadSummary } from "@openbot/contracts/ipc";

export const EMAIL_SORTS = ["date", "tags"] as const;
export type EmailSort = (typeof EMAIL_SORTS)[number];

const TAG_LIST_LIMIT = 60;

interface ListedFolder {
  accountId: string;
  folderPath: string;
}

export interface EmailTagSource extends ListedFolder {
  tagId: string | null;
}

export interface EmailTagListing {
  tag: string | null;
  sort: EmailSort;
  searching: boolean;
  tags: readonly { id: string }[];
}

export function tagSourcesOf(folders: readonly ListedFolder[], listing: EmailTagListing): EmailTagSource[] {
  const { tag, sort, searching, tags } = listing;
  const listed: (string | null)[] = [tag];
  if (tag === null && sort === "tags" && !searching && folders.length * tags.length <= TAG_LIST_LIMIT)
    listed.push(...tags.map((entry) => entry.id));
  return listed.flatMap((tagId) => folders.map(({ accountId, folderPath }) => ({ accountId, folderPath, tagId })));
}

export function sameTagSource(left: EmailTagSource, right: EmailTagSource): boolean {
  return left.accountId === right.accountId && left.folderPath === right.folderPath && left.tagId === right.tagId;
}

export function inTagSource(
  item: ListedFolder & { tagIds: readonly string[] },
  source: EmailTagSource,
  sources: readonly EmailTagSource[],
): boolean {
  if (item.accountId !== source.accountId || item.folderPath !== source.folderPath) return false;
  if (source.tagId !== null) return item.tagIds.includes(source.tagId);
  return !sources.some(
    (other) =>
      other.tagId !== null &&
      other.accountId === item.accountId &&
      other.folderPath === item.folderPath &&
      item.tagIds.includes(other.tagId),
  );
}

type ListedThread = EmailThreadSummary & { key: string };

function messageKeys(thread: ListedThread): string[] {
  return thread.refs.map((ref) => JSON.stringify([thread.accountId, ref.folderPath, ref.uid]));
}

function firstUid(thread: ListedThread): number {
  return thread.refs[0]?.uid ?? Number.POSITIVE_INFINITY;
}

function mergedThread<T extends ListedThread>(left: T, right: T): T {
  const newest = Date.parse(right.at) > Date.parse(left.at) ? right : left;
  const oldest = firstUid(right) < firstUid(left) ? right : left;
  const refs = new Map(
    [...oldest.refs, ...(oldest === left ? right : left).refs].map((ref) => [
      JSON.stringify([ref.folderPath, ref.uid]),
      ref,
    ]),
  );
  return {
    ...newest,
    id: oldest.id,
    key: oldest.key,
    subject: oldest.subject,
    unread: left.unread || right.unread,
    starred: left.starred || right.starred,
    attachments: left.attachments || right.attachments,
    tagIds: [...new Set([...left.tagIds, ...right.tagIds])],
    count: Math.max(left.count, right.count, refs.size),
    refs: [...refs.values()].slice(-EMAIL_LIMITS.refs),
  };
}

export function wholeThreads<T extends ListedThread>(items: readonly T[]): T[] {
  const groups = new Map<string, { thread: T }>();
  for (const item of items) {
    const group = { thread: item };
    const overlapping = new Set(messageKeys(item).flatMap((id) => groups.get(id) ?? []));
    for (const other of overlapping) group.thread = mergedThread(other.thread, group.thread);
    for (const thread of [item, ...[...overlapping].map((other) => other.thread)])
      for (const id of messageKeys(thread)) groups.set(id, group);
  }
  return [...new Set(groups.values())].map((group) => group.thread);
}

export function inTagOrder<T extends { tagIds: readonly string[] }>(
  items: readonly T[],
  tags: readonly { id: string }[],
): T[] {
  const ranks = new Map(tags.map((tag, index) => [tag.id, index]));
  const rankOf = (item: T) => Math.min(tags.length, ...item.tagIds.map((id) => ranks.get(id) ?? tags.length));
  return [...items].sort((left, right) => rankOf(left) - rankOf(right));
}
