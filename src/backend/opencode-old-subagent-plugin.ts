import { join } from "node:path";
import { createOpenBotLogger, toLogValue } from "@openbot/logging";
import { writeWhenChanged } from "./opencode-agent-defaults";
import type { OpenCodePlugin } from "./opencode-plugin";

const logger = createOpenBotLogger("opencode-old-subagent-plugin");

const PLUGIN_ID = "openbot-old-subagent";

const OPENED_CHATS_FILE = "opened-chats.json";

const REFUSAL =
  "This subagent started before OpenCode last opened this chat, so it cannot continue. Call subagent again without sessionID to start a new one. In its prompt, include the task, the context it needs and what the earlier subagent already did, and tell it to check the existing work first.";

export const OPENCODE_OLD_SUBAGENT_PLUGIN: OpenCodePlugin = {
  id: PLUGIN_ID,
  source: `import { readFile } from "node:fs/promises";
const openedChats = new URL(${JSON.stringify(`./${OPENED_CHATS_FILE}`)}, import.meta.url);
const openedAt = async (chat) => {
  try {
    return JSON.parse(await readFile(openedChats, "utf8"))[chat] ?? 0;
  } catch {
    return 0;
  }
};
const createdAt = async (context, sessionID) => {
  try {
    const { time } = await context.session.get({ sessionID });
    return new Date(time.created).getTime();
  } catch {
    return Infinity;
  }
};
export default {
  id: ${JSON.stringify(PLUGIN_ID)},
  async setup(context) {
    await context.tool.hook("execute.before", async (event) => {
      const subagent = event.tool === "subagent" ? event.input?.sessionID : undefined;
      if (typeof subagent !== "string") return;
      if ((await createdAt(context, subagent)) < (await openedAt(event.sessionID)))
        throw new Error(${JSON.stringify(REFUSAL)});
    });
  },
};
`,
};

const openedChats = new Map<string, number>();

export function noteOpenCodeChatOpened(stateDirectory: string | undefined, sessionId: string): void {
  if (!stateDirectory) return;
  openedChats.set(sessionId, Date.now());
  try {
    writeWhenChanged(
      join(stateDirectory, "opencode", PLUGIN_ID),
      OPENED_CHATS_FILE,
      JSON.stringify(Object.fromEntries(openedChats)),
    );
  } catch (cause) {
    logger.warn("OpenBot could not note when OpenCode opened a chat.", toLogValue(cause));
  }
}
