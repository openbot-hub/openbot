import { isBrowserUserAgent } from "../ipc-browser";
import { isDynamicRecord } from "../runtime-values";
import { type AdminDecoder, adminRoute, empty, fields, identifier, type OptionalRouteCodec } from "./admin-wire";

export const BROWSER_USER_AGENT_CAPABILITY = "browser-user-agent";
export const BROWSER_USER_AGENT_ROUTES = {
  set: "/v1/browser/user-agent",
} as const;

const userAgent: AdminDecoder = (value) => {
  if (value !== null && !isBrowserUserAgent(value)) throw new Error("Invalid browser user agent.");
  return value;
};

const setRequest: AdminDecoder = (input) => {
  if (!isDynamicRecord(input) || Object.keys(input).some((key) => key !== "tabId" && key !== "userAgent"))
    throw new Error("Invalid browser user agent request.");
  return fields({ tabId: identifier, userAgent })(input);
};

export const BROWSER_USER_AGENT_CODECS: ReadonlyMap<string, OptionalRouteCodec> = new Map([
  [BROWSER_USER_AGENT_ROUTES.set, adminRoute(setRequest, empty)],
]);
