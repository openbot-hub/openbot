import type { DynamicRecord } from "@openbot/contracts/runtime-values";
import { getRecord } from "./protocol";

const LOCAL_ADDRESSES = ["127.0.0.1", "localhost", "::1"];
const IPV4_WILDCARD = /^(\d{1,3}(?:\.\d{1,3}){0,2})(?:\.\*)+$/u;

export function windowsProxyExceptions(registryOutput: string): string[] {
  const list = /^\s*ProxyOverride\s+REG_(?:EXPAND_)?SZ\s+(.*)$/imu.exec(registryOutput)?.[1] ?? "";
  return list.split(";").flatMap((entry) => {
    const exception = entry.trim();
    if (exception === "" || exception.startsWith("<")) return [];
    const octets = IPV4_WILDCARD.exec(exception)?.[1]?.split(".");
    if (!octets) return [exception.replace(/^\*\./u, "")];
    return [`${[...octets, "0", "0", "0"].slice(0, 4).join(".")}/${octets.length * 8}`];
  });
}

export function withLocalAddressesDirect(env: NodeJS.ProcessEnv, proxyExceptions: readonly string[]): void {
  const own = ownNoProxy(env);
  const exceptions = own ? own.split(",") : proxyExceptions;
  if (process.platform === "win32")
    for (const name of Object.keys(env)) if (name.toUpperCase() === "NO_PROXY") delete env[name];
  env.NO_PROXY = [...new Set([...exceptions.map((entry) => entry.trim()).filter(Boolean), ...LOCAL_ADDRESSES])].join(
    ",",
  );
}

export function commandNoProxy(
  env: NodeJS.ProcessEnv,
  codexConfig: DynamicRecord | null,
): Readonly<Record<string, string>> {
  const policy = getRecord(getRecord(codexConfig, "config"), "shell_environment_policy");
  const configured = Object.keys(getRecord(policy, "set") ?? {}).some((name) => name.toUpperCase() === "NO_PROXY");
  return configured ? {} : { NO_PROXY: ownNoProxy(env) };
}

function ownNoProxy(env: NodeJS.ProcessEnv): string {
  const values = Object.entries(env).filter(([name, value]) => name.toUpperCase() === "NO_PROXY" && value?.trim());
  return (values.find(([name]) => name === "NO_PROXY") ?? values[0])?.[1] ?? "";
}
