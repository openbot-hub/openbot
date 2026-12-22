import { PROVIDER_RETRY_CAPABILITY, PROVIDER_RETRY_ROUTES } from "@openbot/contracts/team-protocol/provider-retry-v1";
import { sourceText } from "@openbot/i18n/source";
import { runCauseEffect } from "../../backend/effect-boundary";
import { parseProviderId } from "../ipc/app-inputs";
import type { TeamApiAdmin } from "./dependencies";
import { HttpError } from "./http-error";
import type { RouteOutcome, TeamApiRequestContext } from "./request-context";
import { readJson, requireAdmin } from "./request-helpers";

export async function routeProviderRetry(
  context: TeamApiRequestContext,
  admin: TeamApiAdmin | undefined,
): Promise<RouteOutcome> {
  const { method, url, capabilities, member, request, json } = context;
  if (method !== "POST" || url.pathname !== PROVIDER_RETRY_ROUTES.retry) return "unmatched";
  const service = admin?.providers?.service;
  if (!service || !capabilities.has(PROVIDER_RETRY_CAPABILITY))
    throw new HttpError(400, sourceText("error.team.providersUnsupported"));
  requireAdmin(member);
  const body = await readJson(request);
  let provider: ReturnType<typeof parseProviderId>;
  try {
    provider = parseProviderId(body.provider);
  } catch {
    throw new HttpError(400, "provider is invalid.");
  }
  await runCauseEffect(service.refreshProvider(provider));
  return json(200, {});
}
