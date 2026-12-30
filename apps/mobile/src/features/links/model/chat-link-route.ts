import { parseChatLinkUrl } from "@openbot/contracts/chat-links";
import { rememberIncomingLink } from "./incoming-links";

export function chatLinkRoute(url: string): { pathname: "/chat-link"; params: { request: string } } | null {
  const link = parseChatLinkUrl(url);
  if (!link) return null;
  const request = rememberIncomingLink({ kind: "chat", url, link });
  return { pathname: "/chat-link", params: { request } };
}
