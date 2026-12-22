import {
  ROUTINE_CHECK_IN_CAPABILITY,
  ROUTINE_CHECK_IN_ROUTES,
} from "@openbot/contracts/team-protocol/routine-check-in-v1";
import { sourceText } from "@openbot/i18n/source";
import { runCauseEffect } from "../../backend/effect-boundary";
import { parseSetAgentCheckIn } from "../ipc/agent-inputs";
import type { TeamApiAgents } from "./dependencies";
import { HttpError } from "./http-error";
import type { RouteOutcome, TeamApiRequestContext } from "./request-context";
import {
  readJson,
  requireAgentLevel,
  requireListedAgent,
  requireVisibleBodyAgent,
  stringField,
} from "./request-helpers";

export async function routeRoutineCheckIn(
  context: TeamApiRequestContext,
  agents: Pick<TeamApiAgents, "listAgents" | "agentCheckIn" | "setAgentCheckIn">,
  hiddenAgentIds: ReadonlySet<string>,
): Promise<RouteOutcome> {
  const { method, url, capabilities, request, json } = context;
  if (method !== "POST" || !Object.values(ROUTINE_CHECK_IN_ROUTES).some((path) => path === url.pathname))
    return "unmatched";
  if (!agents.agentCheckIn || !agents.setAgentCheckIn || !capabilities.has(ROUTINE_CHECK_IN_CAPABILITY))
    throw new HttpError(400, sourceText("error.team.routineCheckInUnsupported"));
  const body = await readJson(request);
  requireVisibleBodyAgent(body, hiddenAgentIds);
  const agentId = stringField(body, "agentId");
  if (context.agentLevel(agentId) === "none") throw new HttpError(404, sourceText("error.team.agentNotFound"));
  requireListedAgent(agents, agentId);
  if (url.pathname === ROUTINE_CHECK_IN_ROUTES.read) return json(200, { on: agents.agentCheckIn(agentId) });
  requireAgentLevel(context, agentId, "manage");
  return json(200, { on: await runCauseEffect(agents.setAgentCheckIn(parseSetAgentCheckIn(body))) });
}
