import type { EmailMessageRef } from "@openbot/contracts/ipc";

export const EMAIL_SORTS = ["date", "tags"] as const;
export type EmailSort = (typeof EMAIL_SORTS)[number];

const TAG_LIST_LIMIT = 24;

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

export function wholeThreads<T extends { accountId: string; refs: readonly EmailMessageRef[] }>(
  items: readonly T[],
): T[] {
  const seen = new Set<string>();
  return [...items]
    .sort((left, right) => right.refs.length - left.refs.length)
    .filter((item) => {
      const ids = item.refs.map((ref) => JSON.stringify([item.accountId, ref.folderPath, ref.uid]));
      if (ids.some((id) => seen.has(id))) return false;
      for (const id of ids) seen.add(id);
      return true;
    });
}

export function inTagOrder<T extends { tagIds: readonly string[] }>(
  items: readonly T[],
  tags: readonly { id: string }[],
): T[] {
  const ranks = new Map(tags.map((tag, index) => [tag.id, index]));
  const rankOf = (item: T) => Math.min(tags.length, ...item.tagIds.map((id) => ranks.get(id) ?? tags.length));
  return [...items].sort((left, right) => rankOf(left) - rankOf(right));
}
