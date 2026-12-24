import assert from "node:assert/strict";
import { spawn, spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import { once } from "node:events";
import {
  chmodSync,
  cpSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  rmSync,
  statSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { setTimeout as delay } from "node:timers/promises";
import { decodeHostUpdateStatus, type UpdatePreference, type UpdateStatus } from "@openbot/contracts/ipc";
import { HOST_UPDATE_CODECS, HOST_UPDATE_ROUTES } from "@openbot/contracts/team-protocol/host-update-v1";
import { createOpenBotLogger } from "@openbot/logging";
import { Effect } from "effect";
import { HostedUpdateAdapter } from "../../src/main/hosted-update-adapter";
import { RequestedUpdate } from "../../src/main/requested-update";
import { checkRestartReadiness } from "../../src/main/update-readiness";
import { UpdateService } from "../../src/main/update-service";

const NAME = "hosted-update-durability-e2e";
const ROOT = resolve(import.meta.dirname, "../..");
const OUT = join(ROOT, ".openbot-build", NAME);
const HOSTED_UPDATE = join(ROOT, "scripts", "hosting", "openbot-hosted-update");
const OLD_VERSION = "9.9.8";
const NEW_VERSION = "9.9.9";
const MEBIBYTE = 1024 * 1024;
const REQUEST_DEADLINE_MS = 10_000;
const logger = createOpenBotLogger(NAME);

const HARNESS = `
source "$1"
INSTALL=$2
EVENTS=$3
SNAPSHOTS=$4
RESTORE=$5/restore
recover() { :; }
systemctl() { echo 0; }
install_hosting() { echo install_hosting >>"$EVENTS"; }
sync() {
  local snapshot
  [ -n "$SNAPSHOTS" ] || return 0
  snapshot="$SNAPSHOTS/$(find "$SNAPSHOTS" -mindepth 1 -maxdepth 1 | wc -l)"
  cp -a "$INSTALL" "$snapshot"
  echo "sync $* -> \${snapshot##*/}" >>"$EVENTS"
}
case $6 in
  apply) apply ;;
  boot) boot ;;
  stage) stage_release "$7" ;;
esac
`;

const REQUEST_HARNESS = `
source "$1"
INSTALL=$2/install
SCRATCH=$2
REQUESTS=$2/requests
STATE=$2/state
FAILURE=$2/failure
uname() { echo x86_64; }
fetch() { cat "$SCRATCH/latest-linux.yml"; }
download() { [ "$BROKEN" != download ] && cp "$SCRATCH/OpenBot.AppImage" "$2"; }
unpack() { cp -a "$SCRATCH/release" "$(dirname "$1")/squashfs-root"; }
prepare_release() { :; }
installed_package() { return 1; }
available_package() { return 0; }
dpkg() { :; }
apt-get() {
  case " $* " in
    *" install "*) [ "$BROKEN" != packages ] || return 100 ;;
  esac
}
BROKEN=$3
set_state waiting
rm -f "$REQUESTS/update-stage"
status=0
set +e
(set -e; stage)
status=$?
rm -f "$STATE"
exit "$status"
`;

interface CrashRecovery {
  snapshot: string;
  markers: string[];
  recovered: boolean;
}

function writeRelease(directory: string, version: string): void {
  mkdirSync(join(directory, "resources"), { recursive: true });
  writeFileSync(join(directory, "openbot.desktop"), `[Desktop Entry]\nX-AppImage-Version=${version}\n`);
  writeFileSync(join(directory, "openbot"), Buffer.alloc(MEBIBYTE, version));
  writeFileSync(join(directory, "resources", "app.asar"), Buffer.alloc(MEBIBYTE, `asar-${version}`));
}

function runStep(
  step: "apply" | "boot" | "stage",
  install: string,
  work: string,
  snapshots: string,
  source = "",
): string[] {
  const events = join(work, `${step}-events`);
  writeFileSync(events, "");
  const result = spawnSync(
    "bash",
    ["-c", HARNESS, NAME, HOSTED_UPDATE, install, events, snapshots, work, step, source],
    {
      encoding: "utf8",
      env: { PATH: process.env.PATH ?? "" },
    },
  );
  assert.equal(result.status, 0, `The ${step} step failed: ${result.stderr}`);
  return readFileSync(events, "utf8").split("\n").filter(Boolean);
}

function filesIn(directory: string): string[] {
  return readdirSync(directory, { recursive: true, encoding: "utf8" }).sort();
}

function sameTree(expected: string, actual: string): boolean {
  if (!existsSync(actual)) return false;
  const files = filesIn(expected);
  if (JSON.stringify(files) !== JSON.stringify(filesIn(actual))) return false;
  return files.every((file) => {
    const path = join(expected, file);
    if (statSync(path).isDirectory()) return statSync(join(actual, file)).isDirectory();
    return readFileSync(path).equals(readFileSync(join(actual, file)));
  });
}

function markersIn(install: string): string[] {
  return [".applying", "staged", "staged.ready"].filter((name) => existsSync(join(install, name)));
}

function recoverFromEachSnapshot(snapshots: string, expected: string, work: string): CrashRecovery[] {
  return readdirSync(snapshots)
    .sort((left, right) => Number(left) - Number(right))
    .map((snapshot) => {
      const install = join(snapshots, snapshot);
      const markers = markersIn(install);
      runStep("boot", install, work, "");
      return { snapshot, markers, recovered: sameTree(expected, join(install, "app")) };
    });
}

function applyScenario(directory: string) {
  const work = join(directory, "apply");
  const install = join(work, "install");
  const expected = join(work, "expected");
  const snapshots = join(work, "snapshots");
  mkdirSync(snapshots, { recursive: true });
  writeRelease(join(install, "app"), OLD_VERSION);
  writeRelease(join(install, "staged"), NEW_VERSION);
  writeFileSync(join(install, "staged.ready"), `${NEW_VERSION}\n`);
  writeRelease(expected, NEW_VERSION);

  const events = runStep("apply", install, work, snapshots);
  assert.deepEqual(
    events.map((event) => event.replace(/ -> \d+$/u, "").replaceAll(install, "$INSTALL")),
    ["sync -f $INSTALL", "sync -f $INSTALL/app", "install_hosting", "sync -f $INSTALL /etc", "sync -f $INSTALL"],
    "The update must write the marker, the new release and the hosting files to disk before it removes its markers, and the removal of the markers before it removes the staged release.",
  );
  assert.deepEqual(markersIn(install), [], "The update left a marker or the staged release.");
  assert.ok(sameTree(expected, join(install, "app")), "The new release is not complete.");

  const recoveries = recoverFromEachSnapshot(snapshots, expected, work);
  for (const recovery of recoveries) {
    assert.ok(
      recovery.recovered,
      `A stop after the write to disk ${recovery.snapshot} (markers: ${recovery.markers.join(", ") || "none"}) did not give the complete new release at the next start.`,
    );
  }
  assert.deepEqual(
    recoveries.at(-1)?.markers,
    ["staged"],
    "The removal of the markers was not on disk before the staged release was removed.",
  );
  return { events, recoveries };
}

function stageScenario(directory: string) {
  const work = join(directory, "stage");
  const install = join(work, "install");
  const source = join(work, "source");
  const snapshots = join(work, "snapshots");
  mkdirSync(install, { recursive: true });
  mkdirSync(snapshots, { recursive: true });
  writeRelease(source, NEW_VERSION);

  const events = runStep("stage", install, work, snapshots, source);
  assert.equal(events.length, 2, "Staging must write the staged release, then staged.ready, to disk.");
  const durable = join(snapshots, "0");
  assert.ok(
    sameTree(source, join(durable, "staged")),
    "The staged release was not complete when it was written to disk.",
  );
  assert.ok(!existsSync(join(durable, "staged.ready")), "staged.ready existed before the staged release was on disk.");
  assert.equal(
    readFileSync(join(snapshots, "1", "staged.ready"), "utf8").trim(),
    NEW_VERSION,
    "staged.ready was not on disk when staging ended.",
  );
  return { events };
}

async function failureReasonScenario(directory: string) {
  const work = join(directory, "reason");
  const install = join(work, "install");
  const requests = join(work, "requests");
  const image = join(work, "OpenBot.AppImage");
  mkdirSync(requests, { recursive: true });
  writeRelease(join(install, "app"), OLD_VERSION);
  chmodSync(join(install, "app", "openbot"), 0o755);
  writeRelease(join(work, "release"), NEW_VERSION);
  cpSync(join(ROOT, "scripts", "hosting"), join(work, "release", "resources", "hosting"), { recursive: true });
  writeFileSync(image, "AppImage");
  const sha512 = createHash("sha512").update(readFileSync(image)).digest("base64");
  const manifest = [
    `version: ${NEW_VERSION}`,
    `path: OpenBot-${NEW_VERSION}-x86_64.AppImage`,
    `sha512: ${sha512}`,
    "files:",
    `  - url: OpenBot-${NEW_VERSION}-x86_64.AppImage`,
    `    sha512: ${sha512}`,
    "    size: 8",
  ];
  writeFileSync(join(work, "latest-linux.yml"), `${manifest.join("\n")}\n`);

  const adapter = new HostedUpdateAdapter({
    currentVersion: OLD_VERSION,
    arch: "x64",
    fetch: Object.assign(async () => new Response(manifest.join("\n")), { preconnect: () => undefined }),
    paths: {
      requests,
      state: join(work, "state"),
      failure: join(work, "failure"),
      stagedReady: join(install, "staged.ready"),
    },
    pollIntervalMs: 20,
  });
  const service = new UpdateService(adapter, {
    currentVersion: OLD_VERSION,
    enabled: true,
    autoDownload: false,
    beforeInstall: async () => undefined,
    platform: "linux",
    initialCheckDelayMs: 3_600_000,
  });
  const preference: UpdatePreference = {
    autoDownload: false,
    allowRemoteUpdates: true,
    autoInstall: false,
    earlyAccess: false,
  };
  const update = new RequestedUpdate({
    updater: service,
    describeReadiness: () =>
      checkRestartReadiness({
        agentWork: [],
        hostBlockers: [],
        activeBrowserControls: 0,
        activeFileTransfers: false,
        updaterBusy: false,
        initializationPending: false,
      }),
    preference,
    savePreference: () => Effect.succeed(preference),
    log: () => {},
  });
  const codec = HOST_UPDATE_CODECS.get(HOST_UPDATE_ROUTES.status);
  assert.ok(codec);

  const stageOnce = async (broken: "packages" | "download" | "nothing") => {
    const settled = new Promise<void>((finish) => {
      const listen = ({ phase }: UpdateStatus) => {
        if (phase !== "ready" && phase !== "error") return;
        service.off("status", listen);
        finish();
      };
      service.on("status", listen);
    });
    void Effect.runPromise(service.downloadUpdate());
    const deadline = Date.now() + REQUEST_DEADLINE_MS;
    while (!existsSync(join(requests, "update-stage"))) {
      assert.ok(Date.now() < deadline, "OpenBot did not ask root to stage the release.");
      await delay(5);
    }
    const root = spawn("bash", ["-c", REQUEST_HARNESS, NAME, HOSTED_UPDATE, work, broken], {
      stdio: ["ignore", "ignore", "pipe"],
    });
    let log = "";
    root.stderr.setEncoding("utf8").on("data", (text: string) => {
      log += text;
    });
    const [status] = await once(root, "close");
    await Promise.race([
      settled,
      delay(REQUEST_DEADLINE_MS, undefined, { ref: false }).then(() => assert.fail("The update did not settle.")),
    ]);
    const wire = codec.response(200, update.snapshot());
    const { phase, errorCode, errorReason } = decodeHostUpdateStatus(wire);
    const { message } = service.getStatus();
    return { status, log, wire, client: { phase, errorCode, errorReason: errorReason ?? null }, message };
  };

  try {
    service.start();
    const checked = await Effect.runPromise(service.checkForUpdates());
    assert.equal(checked.phase, "available", `The release check failed: ${checked.message}`);
    const packages = await stageOnce("packages");
    assert.equal(packages.status, 100, `The stage step did not stop at the package install: ${packages.log}`);
    assert.deepEqual(packages.client, { phase: "error", errorCode: "download_failed", errorReason: "packages" });
    assert.match(packages.message ?? "", /system packages/u);

    const download = await stageOnce("download");
    assert.notEqual(download.status, 0);
    assert.deepEqual(download.client, { phase: "error", errorCode: "download_failed", errorReason: null });
    assert.ok(!Object.hasOwn(Object(download.wire), "errorReason"), "A failed download named a reason.");

    const later = decodeHostUpdateStatus(codec.response(200, { ...Object(packages.wire), errorReason: "later" }));
    assert.equal(later.errorCode, "download_failed");
    assert.equal(later.errorReason, undefined, "A reason of a newer host must not reach the screen.");

    const complete = await stageOnce("nothing");
    assert.equal(complete.status, 0, `The stage step failed: ${complete.log}`);
    assert.deepEqual(complete.client, { phase: "ready", errorCode: null, errorReason: null });
    assert.ok(!existsSync(join(work, "failure")), "A complete update left its failure file.");
    return { packages, download, complete };
  } finally {
    await Effect.runPromise(update.dispose());
    await Effect.runPromise(service.stop());
  }
}

rmSync(OUT, { recursive: true, force: true });
mkdirSync(OUT, { recursive: true });
const directory = mkdtempSync(join(tmpdir(), `${NAME}-`));
try {
  const apply = applyScenario(directory);
  const stage = stageScenario(directory);
  const failureReason = await failureReasonScenario(directory);
  const report = { ok: true, checkedAt: new Date().toISOString(), apply, stage, failureReason };
  writeFileSync(join(OUT, "report.json"), `${JSON.stringify(report, null, 2)}\n`);
  logger.info(`Passed. Report: ${join(OUT, "report.json")}`);
} finally {
  rmSync(directory, { recursive: true, force: true });
}
