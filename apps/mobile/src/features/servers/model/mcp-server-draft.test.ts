import { MASKED_MCP_SECRET, type McpServerConfig, normalizeMcpConfig } from "@openbot/contracts/ipc";
import { ONEDRIVE_FOLDERS_HEADER, ONEDRIVE_MCP_URL, oneDriveFoldersOf } from "@openbot/contracts/onedrive-mcp";
import { describe, expect, it } from "vitest";
import { mcpServerConfig, mcpServerDraft, mcpServerDraftChanged } from "./mcp-server-draft";

function oneDriveServer(folders: string): McpServerConfig {
  return normalizeMcpConfig({
    id: "onedrive-1",
    name: "onedrive",
    enabled: true,
    transport: "http",
    command: "",
    args: [],
    env: [],
    envPassthrough: [],
    workingDirectory: "",
    url: ONEDRIVE_MCP_URL,
    headers: [
      { key: "X-Other", value: "kept" },
      { key: ONEDRIVE_FOLDERS_HEADER, value: folders },
    ],
  });
}

describe("OneDrive folders in the MCP server draft", () => {
  it("shows the folders apart from the other headers and saves a change", () => {
    const saved = oneDriveServer("/Projects/Budget%202026");
    const draft = mcpServerDraft(saved);

    expect(draft.oneDriveFolders).toEqual(["/Projects/Budget 2026"]);
    expect(draft.headers).toEqual([{ key: "X-Other", value: "kept" }]);
    expect(mcpServerDraftChanged(draft, saved)).toBe(false);

    const changed = { ...draft, oneDriveFolders: ["/Projects/Budget 2026", "/Reports, final"] };
    expect(mcpServerDraftChanged(changed, saved)).toBe(true);
    const config = mcpServerConfig(changed, saved.id, saved.enabled);
    expect(oneDriveFoldersOf(config.headers)).toEqual(["/Projects/Budget 2026", "/Reports, final"]);
    expect(config.headers).toContainEqual({ key: "X-Other", value: "kept" });
  });

  it("keeps a masked folder header when the member cannot see it", () => {
    const saved = oneDriveServer(MASKED_MCP_SECRET);
    const draft = mcpServerDraft(saved);

    expect(draft.oneDriveFolders).toBeNull();
    expect(mcpServerConfig(draft, saved.id, saved.enabled).headers).toEqual(saved.headers);
  });

  it("does not hide a folder path that is not valid", () => {
    const saved = oneDriveServer("/Projects");
    const draft = { ...mcpServerDraft(saved), oneDriveFolders: ["/Projects/../Private"] };

    expect(mcpServerDraftChanged(draft, saved)).toBe(true);
  });
});
