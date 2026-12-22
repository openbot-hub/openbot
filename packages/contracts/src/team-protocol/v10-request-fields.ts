import { isDynamicRecord } from "../runtime-values";
import { agentFirstRequest } from "./agent-first-request-v1";
import { decodeApprovalAnswerScope } from "./approval-request-scope-v1";
import { isAgentCreateRoute } from "./current";

export function requestFieldsV10(method: string, path: string, value: unknown) {
  if (isAgentCreateRoute(method, path) && isDynamicRecord(value)) return agentFirstRequest(value);
  const scope = decodeApprovalAnswerScope(method, path, value);
  return scope.scope ? scope : undefined;
}
