import assert from "node:assert/strict";
import { execFileSync, spawn } from "node:child_process";
import { once } from "node:events";
import { mkdir, mkdtemp, readFile, rm } from "node:fs/promises";
import { connect, createServer } from "node:net";
import { join, resolve } from "node:path";
import electronPath from "electron";
import { withoutElectronRuntimeFlags } from "./electron-spawn-env";

const OUT = resolve(import.meta.dirname, "../.openbot-build/github-write-once-e2e");
const PROXIED_HOST = "github.test";
const DEADLINE_MS = 40_000;

await mkdir(OUT, { recursive: true });
const root = await mkdtemp(join(OUT, "run-"));
const entry = join(root, "main.cjs");
execFileSync("bun", [
  "build",
  resolve(import.meta.dirname, "github-write-once-electron.ts"),
  "--target=node",
  "--format=cjs",
  "--external=electron",
  `--outfile=${entry}`,
]);

let tunnels = 0;
const proxy = createServer((socket) => {
  socket.on("error", () => undefined);
  socket.once("data", (data) => {
    const port = Number(/^CONNECT github\.test:(\d+)/u.exec(String(data))?.[1]);
    if (!port) return socket.destroy();
    tunnels += 1;
    const upstream = connect(port, "127.0.0.1", () => {
      socket.write("HTTP/1.1 200 OK\r\n\r\n");
      socket.pipe(upstream).pipe(socket);
    });
    upstream.on("error", () => socket.destroy());
    upstream.on("close", () => socket.destroy());
    socket.on("close", () => upstream.destroy());
  });
});
proxy.listen(0, "127.0.0.1");
await once(proxy, "listening");
const address = proxy.address();
assert(address && typeof address === "object", "The proxy has no port.");
const proxyUrl = `http://127.0.0.1:${address.port}`;

async function run(name: string, host: string, variables: NodeJS.ProcessEnv): Promise<boolean> {
  const directory = join(root, name);
  await mkdir(directory);
  const key = ["-keyout", join(directory, "key.pem"), "-out", join(directory, "cert.pem")];
  execFileSync("openssl", ["req", "-x509", "-newkey", "rsa:2048", "-nodes", ...key, "-subj", `/CN=${host}`], {
    stdio: "ignore",
  });
  const platform = process.platform === "linux" ? ["--no-sandbox", "--ozone-platform=headless"] : [];
  const child = spawn(String(electronPath), [...platform, `--user-data-dir=${join(directory, "profile")}`, entry], {
    env: {
      ...withoutElectronRuntimeFlags(process.env),
      XDG_CURRENT_DESKTOP: "",
      ...variables,
      OPENBOT_E2E_ROOT: directory,
      OPENBOT_E2E_HOST: host,
    },
    stdio: ["ignore", "ignore", "inherit"],
    timeout: DEADLINE_MS,
  });
  const [code] = await once(child, "exit");
  const report = await readFile(join(directory, "report.json"), "utf8").catch(() => "The run gave no report.");
  process.stdout.write(`${name}: ${report}\n`);
  return code === 0;
}

const arms = [run("direct", "localhost", {})];
if (process.platform === "linux")
  arms.push(run("system-proxy", PROXIED_HOST, { https_proxy: proxyUrl, HTTPS_PROXY: proxyUrl }));
const passed = (await Promise.all(arms)).every(Boolean);
proxy.close();
await rm(root, { recursive: true, force: true });
process.stdout.write(`Connections through the proxy: ${tunnels}\n`);
assert(passed, "github-write-once-e2e failed");
assert(process.platform !== "linux" || tunnels > 5, "The calls did not use the system proxy.");
