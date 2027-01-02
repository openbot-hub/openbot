import { parseWebAppChatUrl } from "@openbot/contracts/chat-links";
import { router } from "expo-router";
import { rememberIncomingLink } from "./incoming-links";

export function openChatLink(url: string): boolean {
  const link = parseWebAppChatUrl(url);
  if (!link) return false;
  const request = rememberIncomingLink({ kind: "chat", url, link });
  router.push({ pathname: "/chat-link", params: { request } });
  return true;
}
