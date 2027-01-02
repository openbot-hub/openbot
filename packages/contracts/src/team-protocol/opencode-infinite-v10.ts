import {
  type AdminDecoder,
  adminRoute,
  boolean,
  empty,
  fields,
  nullable,
  type OptionalRouteCodec,
  oneOf,
  string,
} from "./admin-wire";
import { isOneOf } from "../runtime-values";
import { PROVIDERS_ADMIN_CAPABILITY } from "./providers-v1";

export const OPENCODE_INFINITE_CAPABILITY = PROVIDERS_ADMIN_CAPABILITY;
export const OPENCODE_INFINITE_SETTINGS_CAPABILITY = PROVIDERS_ADMIN_CAPABILITY;

export const OPENCODE_INFINITE_MODES = [
  "AUTO",
  "WARP",
  "TOR",
  "PROXY",
  "SOCKS",
  "MULLVAD",
  "WINDSCRIBE",
  "PSIPHON",
  "LANTERN",
  "URNETWORK",
  "NONE",
] as const;

export type OpenCodeInfiniteMode = (typeof OPENCODE_INFINITE_MODES)[number];

export const OPENCODE_INFINITE_ROUTES = {
  status: "/v1/admin/opencode-infinite/v10/status",
  rotate: "/v1/admin/opencode-infinite/v10/rotate",
  checkIp: "/v1/admin/opencode-infinite/v10/check-ip",
  clearBurned: "/v1/admin/opencode-infinite/v10/clear-burned",
  setMode: "/v1/admin/opencode-infinite/v10/mode",
  setAutoRoute: "/v1/admin/opencode-infinite/v10/auto-route",
  settings: "/v1/admin/opencode-infinite/v10/settings",
  saveSettings: "/v1/admin/opencode-infinite/v10/save-settings",
} as const;

const mode: AdminDecoder = (value) => {
  if (!isOneOf(OPENCODE_INFINITE_MODES, value)) throw new Error("Invalid OpenCode Infinite mode.");
  return value;
};

const controlProtocol: AdminDecoder = (value) => {
  if (value !== 2) throw new Error("Unsupported OpenCode Infinite control protocol.");
  return 2;
};

const status = fields({
  available: boolean,
  state: oneOf("owned", "adopted"),
  mode: string(64),
  active: string(64),
  ip: string(128),
  rotating: boolean,
  recovering: boolean,
  controlProtocol,
});

const actionResult = fields(
  { ok: boolean },
  {
    message: nullable(string(1024)),
    mode: nullable(string(64)),
    ip: nullable(string(128)),
  },
);

export const OPENCODE_INFINITE_CODECS: ReadonlyMap<string, OptionalRouteCodec> = new Map([
  [OPENCODE_INFINITE_ROUTES.status, adminRoute(empty, status)],
  [OPENCODE_INFINITE_ROUTES.rotate, adminRoute(empty, actionResult)],
  [OPENCODE_INFINITE_ROUTES.checkIp, adminRoute(empty, actionResult)],
  [OPENCODE_INFINITE_ROUTES.clearBurned, adminRoute(empty, actionResult)],
  [OPENCODE_INFINITE_ROUTES.setMode, adminRoute(fields({ mode }), actionResult)],
  [OPENCODE_INFINITE_ROUTES.setAutoRoute, adminRoute(fields({ enabled: boolean }), actionResult)],
  [OPENCODE_INFINITE_ROUTES.settings, adminRoute(empty, fields({ enabled: boolean, sidecarPath: nullable(string(4096)) }))],
  [OPENCODE_INFINITE_ROUTES.saveSettings, adminRoute(fields({ enabled: boolean, sidecarPath: nullable(string(4096)) }), fields({ enabled: boolean, sidecarPath: nullable(string(4096)) }))],
]);
