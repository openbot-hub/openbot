import {
  type ConversationMessage,
  marketplaceSuggestionEvent,
  mcpSignInEvent,
  settingLinkEvent,
  skillSuggestionEvent,
} from "@openbot/contracts/ipc";
import { decodePluginCatalog, PLUGIN_CATALOG_PATH } from "@openbot/contracts/plugin-catalog";
import { accountRequest } from "./account";
import { isChatMessage } from "./workspace";

export type AgentCard =
  | { kind: "app"; appId: string }
  | { kind: "signIn" }
  | { kind: "setting" }
  | { kind: "skill"; name: string };

export function agentCard(message: ConversationMessage): AgentCard | null {
  const app = marketplaceSuggestionEvent(message);
  if (app) return { kind: "app", appId: app.appId };
  if (mcpSignInEvent(message)) return { kind: "signIn" };
  if (settingLinkEvent(message)) return { kind: "setting" };
  const skill = skillSuggestionEvent(message);
  return skill && { kind: "skill", name: skill.skillName };
}

export function shownRows<Row>(rows: readonly Row[], messageOf: (row: Row) => ConversationMessage): Row[] {
  const later = new Set<string>();
  return rows
    .toReversed()
    .filter((row) => {
      const message = messageOf(row);
      if (!agentCard(message)) return isChatMessage(message);
      const subject = `${message.itemType}\n${message.skillSuggestion?.name ?? ""}`;
      if (later.has(subject)) return false;
      later.add(subject);
      return true;
    })
    .reverse();
}

let catalogNames: Promise<ReadonlyMap<string, string>> | null = null;

async function readCatalogNames(): Promise<ReadonlyMap<string, string>> {
  const { response, body } = await accountRequest(PLUGIN_CATALOG_PATH, { method: "GET" });
  if (!response.ok) throw new Error(`The app list answered ${response.status}.`);
  const catalog = decodePluginCatalog(body);
  return new Map(catalog.plugins.map((plugin) => [plugin.slug, plugin.name]));
}

export async function catalogAppName(appId: string): Promise<string | null> {
  catalogNames ??= readCatalogNames();
  try {
    return (await catalogNames).get(appId) ?? null;
  } catch {
    catalogNames = null;
    return null;
  }
}
