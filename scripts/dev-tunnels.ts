import { type ChildProcess, execFile, spawn } from "node:child_process";
import { existsSync } from "node:fs";
import { promisify } from "node:util";
import { isDynamicRecord, isString } from "@openbot/contracts/runtime-values";
import { createOpenBotLogger } from "@openbot/logging";

import { stopGroupWhenSupervisorExits } from "./dev-automation/supervisor-guard";
import { developmentChildEnvironment } from "./development-environment";

const logger = createOpenBotLogger("dev-tunnel");

const TUNNEL_URL = /https:\/\/[a-z0-9-]+\.trycloudflare\.com/u;
const TUNNEL_TIMEOUT_MS = 45_000;
const TAILSCALE_MAC_APP = "/Applications/Tailscale.app/Contents/MacOS/Tailscale";
const TAILSCALE_READY = "Available within your tailnet";
const TAILSCALE_MISSING = "Tailscale is not installed. Install it from https://tailscale.com/download.";
const runCommand = promisify(execFile);

type OpenTunnel = (port: string, tunnels: ChildProcess[]) => Promise<string>;

export interface TunnelledSpec {
  name: string;
  env: NodeJS.ProcessEnv;
}

export function signalTunnelUrl(origin: string): string {
  return `${origin.replace("https://", "wss://")}/v1/signal`;
}

export async function attachTailscale(specs: TunnelledSpec[]): Promise<() => void> {
  const command = existsSync(TAILSCALE_MAC_APP) ? TAILSCALE_MAC_APP : "tailscale";
  const host = await readTailscaleHost(command);
  let previous = Promise.resolve("");
  const openInSequence: OpenTunnel = (port, tunnels) => {
    previous = previous.then(() =>
      openTunnelProcess(tunnels, {
        command,
        args: ["serve", `--https=${port}`, `http://127.0.0.1:${port}`],
        name: "Tailscale",
        port,
        missing: TAILSCALE_MISSING,
        readUrl: (output) => (output.includes(TAILSCALE_READY) ? `https://${host}:${port}` : undefined),
      }),
    );
    return previous;
  };
  const close = await attachMobileTunnels(specs, "--tailscale", openInSequence);
  for (const spec of specs) if (spec.name === "api") spec.env.OPENBOT_DEV_GUARD_FORWARDED = "true";
  logger.info("In the app, open Settings > Mobile Connect and scan the code with a phone on the same tailnet.");
  return close;
}

async function readTailscaleHost(command: string): Promise<string> {
  const { stdout } = await runCommand(command, ["status", "--json", "--peers=false"], {
    env: tunnelEnvironment(),
  }).catch((error: unknown) => {
    if (isDynamicRecord(error) && error.code === "ENOENT") throw new Error(TAILSCALE_MISSING);
    throw new Error(`Tailscale does not reply. Start it.\n${error instanceof Error ? error.message : ""}`.trim());
  });
  const status = JSON.parse(stdout);
  if (!isDynamicRecord(status) || status.BackendState !== "Running") {
    throw new Error("Tailscale is not connected. Open Tailscale, sign in and connect.");
  }
  const host = Array.isArray(status.CertDomains) ? status.CertDomains.find(isString) : undefined;
  if (!host) {
    throw new Error(
      "Turn on MagicDNS and HTTPS certificates at https://login.tailscale.com/admin/dns, then try again.",
    );
  }
  return host;
}

export async function attachMobileTunnels(
  specs: TunnelledSpec[],
  flag = "--tunnel",
  open: OpenTunnel = openTunnel,
): Promise<() => void> {
  const { signalUrl, apiUrl, close } = await openSignalAndApiTunnels(specs, flag, open);
  const signal = signalTunnelUrl(signalUrl);
  const tunnelled = {
    REMOTE_SIGNAL_URL: signal,
    OPENBOT_REMOTE_SIGNAL_URL: signal,
    OPENBOT_MOBILE_AUTH_API_URL: apiUrl,
  };
  for (const spec of specs) Object.assign(spec.env, tunnelled);
  logger.info(`Mobile Connect API: ${apiUrl}. Signal: ${tunnelled.REMOTE_SIGNAL_URL}.`);
  return close;
}

export async function openSignalAndApiTunnels(specs: TunnelledSpec[], flag: string, open: OpenTunnel = openTunnel) {
  const signalPort = specs.find((spec) => spec.name === "remote")?.env.REMOTE_SIGNAL_PORT;
  const apiPort = specs.find((spec) => spec.name === "api")?.env.OPENBOT_API_PORT;
  if (!signalPort || !apiPort || !specs.some((spec) => spec.name === "app"))
    throw new Error(`${flag} needs Signal, the account API and the app: use the app or all target.`);
  const tunnels: ChildProcess[] = [];
  const close = () => {
    for (const tunnel of tunnels) if (tunnel.exitCode === null) tunnel.kill("SIGTERM");
  };
  process.once("exit", close);
  try {
    const [signalUrl, apiUrl] = await Promise.all([open(signalPort, tunnels), open(apiPort, tunnels)]);
    return { signalUrl, apiUrl, close };
  } catch (error) {
    close();
    throw error;
  }
}

function openTunnel(port: string, tunnels: ChildProcess[]): Promise<string> {
  return openTunnelProcess(tunnels, {
    command: "cloudflared",
    args: ["tunnel", "--no-autoupdate", "--url", `http://127.0.0.1:${port}`],
    name: "cloudflared",
    port,
    missing: "cloudflared is not installed. Install it with `brew install cloudflared`.",
    readUrl: (output) => TUNNEL_URL.exec(output)?.[0],
  });
}

function tunnelEnvironment(): NodeJS.ProcessEnv {
  return { ...developmentChildEnvironment(process.env, "app"), TAILSCALE_BE_CLI: "1" };
}

interface TunnelProcess {
  command: string;
  args: string[];
  name: string;
  port: string;
  missing: string;
  readUrl(output: string): string | undefined;
}

function openTunnelProcess(
  tunnels: ChildProcess[],
  { command, args, name, port, missing, readUrl }: TunnelProcess,
): Promise<string> {
  const tunnel = spawn(command, args, {
    stdio: ["ignore", "pipe", "pipe"],
    env: tunnelEnvironment(),
    detached: process.platform !== "win32",
  });
  tunnels.push(tunnel);
  stopGroupWhenSupervisorExits(tunnel.pid, (error) =>
    logger.warn(`${name} will keep port ${port} open if this script is killed:`, error.message),
  );
  return new Promise((resolve, reject) => {
    let output = "";
    let opened = false;
    const timer = setTimeout(
      () => fail(new Error(`${name} did not open a tunnel to port ${port}.\n${output.trim()}`)),
      TUNNEL_TIMEOUT_MS,
    );
    const read = (chunk: Buffer) => {
      output = (output + chunk.toString()).slice(-8_192);
      const url = readUrl(output);
      if (!url) return;
      opened = true;
      clearTimeout(timer);
      tunnel.stdout?.off("data", read);
      tunnel.stderr?.off("data", read);
      tunnel.stdout?.resume();
      tunnel.stderr?.resume();
      resolve(url);
    };
    const fail = (error: Error) => {
      clearTimeout(timer);
      reject(error);
    };
    tunnel.stdout?.on("data", read);
    tunnel.stderr?.on("data", read);
    tunnel.once("error", () => fail(new Error(missing)));
    tunnel.once("close", (code) => {
      if (!opened) fail(new Error(`${name} stopped with code ${code ?? "unknown"}.\n${output.trim()}`));
      else if (!tunnel.killed)
        logger.warn(`${name} stopped. Port ${port} has no outside address now. Start the dev stack again.`);
    });
  });
}
