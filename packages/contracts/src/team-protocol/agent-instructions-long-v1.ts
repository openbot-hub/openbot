import {
  type AdminDecoder,
  adminRoute,
  boolean,
  fields,
  identifier,
  type OptionalRouteCodec,
  oneOf,
  string,
} from "./admin-wire";

export const AGENT_INSTRUCTIONS_LONG_CAPABILITY = "agent-instructions-long-v1";

export const AGENT_INSTRUCTIONS_LONG_ROUTES = {
  save: "/v1/admin/agents/instructions/save-long",
} as const;

const MAXIMUM_BYTES = 256_000;

const savedText: AdminDecoder = (value) => {
  const text = string(MAXIMUM_BYTES)(value);
  if (new TextEncoder().encode(String(text)).byteLength > MAXIMUM_BYTES) throw new Error("Invalid admin text.");
  return text;
};

export const AGENT_INSTRUCTIONS_LONG_CODECS: ReadonlyMap<string, OptionalRouteCodec> = new Map([
  [
    AGENT_INSTRUCTIONS_LONG_ROUTES.save,
    adminRoute(
      fields({ agentId: identifier, text: savedText, expected: string(MAXIMUM_BYTES) }),
      fields({ fileName: oneOf("AGENTS.md", "CLAUDE.md"), exists: boolean, text: string(MAXIMUM_BYTES) }),
    ),
  ],
]);
