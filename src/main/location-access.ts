import type { LocationAccess } from "@openbot/contracts/ipc";
import { createOpenBotLogger, toLogValue } from "@openbot/logging";
import { Effect, Schema } from "effect";
import { objcRuntime } from "./mac-panel-activation";

const logger = createOpenBotLogger("location-access");

const STATUS_NOT_DETERMINED = 0;
const STATUS_RESTRICTED = 1;
const STATUS_DENIED = 2;
const ANSWER_POLL_MS = 250;
const ANSWER_TIMEOUT_MS = 60_000;

class MacLocationUnavailable extends Schema.TaggedError<MacLocationUnavailable>()("MacLocationUnavailable", {
  cause: Schema.Defect(),
}) {}

let keptManager: unknown = null;

function macLocation() {
  const objc = objcRuntime();
  const managerClass = objc.getClass("CLLocationManager");
  if (!managerClass) throw new Error("Core Location is not loaded.");
  keptManager ??= objc.sendPointer(objc.sendPointer(managerClass, objc.sel("alloc")), objc.sel("init"));
  const manager = keptManager;
  if (!manager) throw new Error("Core Location gave no location manager.");
  return {
    enabled: () => objc.sendGetBool(managerClass, objc.sel("locationServicesEnabled")),
    status: () => objc.sendInt32(manager, objc.sel("authorizationStatus")),
    request: () => objc.sendVoid(manager, objc.sel("requestWhenInUseAuthorization")),
  };
}

function native<Result>(call: () => Result) {
  return Effect.try({ try: call, catch: (cause) => new MacLocationUnavailable({ cause }) });
}

const requestMacLocationAccess = Effect.fn("LocationAccess.requestMac")(function* () {
  const location = yield* native(macLocation);
  if (!(yield* native(location.enabled))) return "denied" as const;
  let status = yield* native(location.status);
  if (status === STATUS_NOT_DETERMINED) yield* native(location.request);
  for (let waited = 0; status === STATUS_NOT_DETERMINED && waited < ANSWER_TIMEOUT_MS; waited += ANSWER_POLL_MS) {
    yield* Effect.sleep(ANSWER_POLL_MS);
    status = yield* native(location.status);
  }
  if (status === STATUS_NOT_DETERMINED) return "unanswered" as const;
  return status === STATUS_DENIED || status === STATUS_RESTRICTED ? ("denied" as const) : ("ready" as const);
});

export const requestLocationAccess = Effect.fn("LocationAccess.request")(
  function* (): Effect.fn.Return<LocationAccess> {
    if (process.platform === "linux") return process.env.GOOGLE_API_KEY ? "ready" : "unsupported";
    if (process.platform !== "darwin") return "ready";
    return yield* requestMacLocationAccess().pipe(
      Effect.catch((error) => {
        logger.warn("Unable to ask macOS for the location.", toLogValue(error.cause));
        return Effect.succeed("unknown" as const);
      }),
    );
  },
);
