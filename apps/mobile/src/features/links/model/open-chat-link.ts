import { router } from "expo-router";
import { chatLinkRoute } from "./chat-link-route";

export function openChatLink(url: string): boolean {
  const route = chatLinkRoute(url);
  if (!route) return false;
  router.push(route);
  return true;
}
