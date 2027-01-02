import type { BrowserLocation, BrowserPermissionAnswer, OpenBotDesktopApi } from "@openbot/contracts/ipc";
import { BROWSER_LOCATION_ACCURACY_LIMIT } from "@openbot/contracts/team-protocol/browser-permissions-v1";

const LOCATION_TIMEOUT_MS = 20_000;
const LOCATION_MAX_AGE_MS = 60_000;

function accuracyOf(accuracy: number): number | null {
  return Number.isFinite(accuracy) && accuracy >= 0 ? Math.min(accuracy, BROWSER_LOCATION_ACCURACY_LIMIT) : null;
}

type LocationReadFailure = "denied" | "unavailable";
type DeviceLocationRead = { location: BrowserLocation } | { failure: LocationReadFailure };

function readDeviceLocation(): Promise<DeviceLocationRead> {
  return new Promise((resolve) => {
    if (!("geolocation" in navigator)) {
      resolve({ failure: "unavailable" });
      return;
    }
    navigator.geolocation.getCurrentPosition(
      ({ coords }) =>
        resolve({
          location: {
            latitude: coords.latitude,
            longitude: coords.longitude,
            accuracyMeters: accuracyOf(coords.accuracy),
          },
        }),
      (error) => resolve({ failure: error.code === error.PERMISSION_DENIED ? "denied" : "unavailable" }),
      { enableHighAccuracy: false, maximumAge: LOCATION_MAX_AGE_MS, timeout: LOCATION_TIMEOUT_MS },
    );
  });
}

export type LocationAnswerResult = "answered" | "unsupported" | LocationReadFailure;

export async function answerLocationRequest(
  browser: Pick<OpenBotDesktopApi["browser"], "answerPermission" | "requestLocationAccess">,
  server: { id: string; kind: string } | null | undefined,
  answer: Omit<BrowserPermissionAnswer, "location">,
): Promise<LocationAnswerResult> {
  const access = answer.allow ? await browser.requestLocationAccess() : "ready";
  if (access === "unanswered") return "unavailable";
  if (access === "denied" || access === "unsupported") return access;
  if (!answer.allow || server?.kind !== "remote") {
    await browser.answerPermission(answer, server?.id);
    return "answered";
  }
  const read = await readDeviceLocation();
  if ("failure" in read) return access === "unknown" ? "denied" : read.failure;
  await browser.answerPermission({ ...answer, location: read.location }, server.id);
  return "answered";
}
