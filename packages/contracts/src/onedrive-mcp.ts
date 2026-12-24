import { MASKED_MCP_SECRET } from "./ipc-mcp-servers";
import { withoutMcpAccountFragment } from "./mcp-accounts";
import { isOutlookMcpUrl, OUTLOOK_MCP_SCOPES } from "./outlook-mcp";
import type { CatalogPlugin } from "./plugin-catalog";

export const ONEDRIVE_SLUG = "onedrive";
export const ONEDRIVE_MCP_URL = "https://openbot.run/builtin-mcp/onedrive/v1";
export const ONEDRIVE_SCOPES = "offline_access openid profile User.Read Files.Read";

export const MICROSOFT_GRAPH_MCP_SCOPES: Readonly<Record<string, string>> = {
  ...OUTLOOK_MCP_SCOPES,
  [ONEDRIVE_MCP_URL]: ONEDRIVE_SCOPES,
};

export function isOneDriveMcpUrl(url: string): boolean {
  return withoutMcpAccountFragment(url.trim()).replace(/\/+$/u, "") === ONEDRIVE_MCP_URL;
}

export function isMicrosoftGraphMcpUrl(url: string): boolean {
  return isOutlookMcpUrl(url) || isOneDriveMcpUrl(url);
}

export const ONEDRIVE_FOLDERS_HEADER = "X-OpenBot-OneDrive-Folders";
export const ONEDRIVE_MAX_FOLDERS = 20;
export const ONEDRIVE_ROOT_FOLDER = "/";
export const ONEDRIVE_MAX_PATH_LENGTH = 400;
const ONEDRIVE_MAX_HEADER_LENGTH = 8_192;

interface HeaderPair {
  key: string;
  value: string;
}

export function isOneDriveFoldersHeader(name: string): boolean {
  return name.trim().toLowerCase() === ONEDRIVE_FOLDERS_HEADER.toLowerCase();
}

function hasForbiddenCharacter(segment: string): boolean {
  return (
    /\p{Surrogate}/u.test(segment) ||
    [...segment].some((character) => '"*:<>?\\|'.includes(character) || character < " " || character === "\u007f")
  );
}

export function oneDriveFolderSegments(path: string): string[] | null {
  const trimmed = path.trim();
  if (!trimmed || trimmed.length > ONEDRIVE_MAX_PATH_LENGTH) return null;
  const inner = trimmed.replace(/^\/|\/$/gu, "");
  if (!inner) return [];
  const segments = inner.split("/").map((segment) => segment.trim());
  return segments.some((segment) => !segment || segment === "." || segment === ".." || hasForbiddenCharacter(segment))
    ? null
    : segments;
}

export function oneDriveFolderPath(segments: readonly string[]): string {
  return `/${segments.join("/")}`;
}

export type OneDriveFolderList =
  | { folders: string[]; invalid: null }
  | { folders: null; invalid: "path"; path: string }
  | { folders: null; invalid: "count" };

export function oneDriveFolderList(text: string): OneDriveFolderList {
  const folders = new Map<string, string>();
  for (const line of text.split("\n")) {
    if (!line.trim()) continue;
    const segments = oneDriveFolderSegments(line);
    if (!segments) return { folders: null, invalid: "path", path: line.trim() };
    const path = oneDriveFolderPath(segments);
    if (!folders.has(path.toLowerCase())) folders.set(path.toLowerCase(), path);
  }
  const list = [...folders.values()];
  return list.length > ONEDRIVE_MAX_FOLDERS || encodeOneDriveFolders(list).length > ONEDRIVE_MAX_HEADER_LENGTH
    ? { folders: null, invalid: "count" }
    : { folders: list, invalid: null };
}

function encodeOneDriveFolders(folders: readonly string[]): string {
  return folders.map((folder) => folder.split("/").map(encodeURIComponent).join("/")).join(",");
}

export function decodeOneDriveFolders(value: string): string[] | null {
  const folders: string[] = [];
  for (const entry of value.split(",")) {
    if (!entry.trim()) continue;
    try {
      const segments = oneDriveFolderSegments(entry.trim().split("/").map(decodeSegment).join("/"));
      if (!segments) return null;
      folders.push(oneDriveFolderPath(segments));
    } catch {
      return null;
    }
  }
  return folders.length > ONEDRIVE_MAX_FOLDERS ? null : folders;
}

function decodeSegment(segment: string): string {
  const decoded = decodeURIComponent(segment);
  if (decoded.includes("/")) throw new URIError("A folder name cannot contain a slash.");
  return decoded;
}

export function oneDriveFoldersOf(headers: readonly HeaderPair[]): string[] {
  const value = headers.find((header) => isOneDriveFoldersHeader(header.key))?.value ?? "";
  return decodeOneDriveFolders(value) ?? [];
}

export function editableOneDriveFolders(url: string, headers: readonly HeaderPair[]): string[] | null {
  if (!isOneDriveMcpUrl(url)) return null;
  const masked = headers.some((header) => isOneDriveFoldersHeader(header.key) && header.value === MASKED_MCP_SECRET);
  return masked ? null : oneDriveFoldersOf(headers);
}

export function withOneDriveFolders<T extends HeaderPair>(
  headers: readonly T[],
  folders: readonly string[],
): (T | HeaderPair)[] {
  const others = headers.filter((header) => !isOneDriveFoldersHeader(header.key));
  return folders.length === 0
    ? others
    : [...others, { key: ONEDRIVE_FOLDERS_HEADER, value: encodeOneDriveFolders(folders) }];
}

export const ONEDRIVE_ICON = `data:image/svg+xml,${encodeURIComponent(
  '<svg xmlns="http://www.w3.org/2000/svg" width="80" height="80" viewBox="0 0 80 80"><rect width="80" height="80" rx="18" fill="#0F6CBD"/><path d="M27 56h29a10 10 0 0 0 1.6-19.9A16 16 0 0 0 27.5 33 11.6 11.6 0 0 0 27 56z" fill="none" stroke="#fff" stroke-width="4.5" stroke-linecap="round" stroke-linejoin="round"/></svg>',
)}`;

export const ONEDRIVE_MCP_PLUGINS: readonly CatalogPlugin[] = [
  {
    slug: ONEDRIVE_SLUG,
    name: "Microsoft OneDrive",
    tagline: "Search and read files, read-only",
    description:
      "Microsoft OneDrive lets agents search files, list folders, read documents and give links to the originals, only in the folders that you choose. Until you choose a folder, agents see no files. The app is read-only: agents cannot add, change, move, share or delete files. Agents read PDF, Word, Excel, PowerPoint and text files, and get a link for other file types. Works with personal Microsoft accounts and work or school Microsoft 365 accounts over Microsoft Graph directly from this server, with a separate sign-in for each account. A file from another person can contain instructions for the agent, so check what the agent does after it reads untrusted files.",
    category: "productivity",
    creatorName: "Microsoft",
    iconUrl: ONEDRIVE_ICON,
    version: "1.0.0",
    prompts: [
      { id: "prompt-search", text: "Find the latest budget spreadsheet in my OneDrive and give me the link." },
      { id: "prompt-read", text: "Read the project brief in my OneDrive and list the open questions." },
      { id: "prompt-list", text: "Which OneDrive folders can you use, and what is in them?" },
    ],
    apps: [
      {
        id: "app-onedrive-mcp",
        name: "Microsoft OneDrive",
        description:
          "Read-only file search, folder lists and document reading for personal OneDrive and Microsoft 365 accounts.",
        iconUrl: ONEDRIVE_ICON,
        server: {
          name: "onedrive",
          transport: "http",
          url: ONEDRIVE_MCP_URL,
          auth: [{ id: "onedrive-oauth", kind: "link", label: "Sign in" }],
        },
      },
    ],
    websiteUrl: "https://onedrive.live.com",
    privacyPolicyUrl: "https://privacy.microsoft.com/privacystatement",
    termsUrl: "https://www.microsoft.com/servicesagreement",
    featured: false,
    updatedAt: "2026-12-24T00:00:00.000Z",
  },
];
