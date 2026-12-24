import type { OptionalRouteCodec } from "./admin-wire";
import { AGENT_TASKS_CODECS, AGENT_TASKS_ROUTES } from "./agent-tasks-v1";

export const AGENT_THREAD_TYPED_CAPABILITY = "agent-thread-typed-v1";
export const AGENT_THREAD_TYPED_ROUTES = {
  send: "/v1/agent-threads/send-typed",
} as const;

const send = AGENT_TASKS_CODECS.get(AGENT_TASKS_ROUTES.send);
if (!send) throw new Error(`No agent-tasks-v1 codec for ${AGENT_TASKS_ROUTES.send}.`);

export const AGENT_THREAD_TYPED_CODECS: ReadonlyMap<string, OptionalRouteCodec> = new Map([
  [AGENT_THREAD_TYPED_ROUTES.send, send],
]);
