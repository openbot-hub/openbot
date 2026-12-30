import { isDynamicRecord } from "../runtime-values";
import { TEAM_API_ROUTES } from "../team-api-routes";
import { providerAccountId } from "./provider-accounts-v1";
import { teamRoutePathname } from "./route-pathname";

export function decodeAgentCreateAccount(method: string, path: string, source: unknown) {
  if (method !== "POST" || teamRoutePathname(path) !== TEAM_API_ROUTES.agents.all) return {};
  if (!isDynamicRecord(source) || source.providerAccountId === undefined) return {};
  return { providerAccountId: providerAccountId(source.providerAccountId) };
}
