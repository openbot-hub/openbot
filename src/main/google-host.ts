import { sourceText } from "@openbot/i18n/source";
import { Effect, Result, Semaphore } from "effect";
import { type CentralAuthOperationError, hasAuthCode } from "./central-auth-effects";

export interface GoogleHostTicket {
  ticket: string;
  signalUrl: string;
}

export interface GoogleHost {
  prepare: () => Effect.Effect<void, Error>;
  ticket: (signal: AbortSignal) => Promise<GoogleHostTicket>;
}

export interface GoogleHostOptions {
  hostId: () => string | null;
  credential: (hostId: string) => string | null;
  signedIn: () => boolean;
  register: () => Effect.Effect<void, { readonly cause: unknown }>;
  issueTicket: (hostId: string) => Effect.Effect<GoogleHostTicket, CentralAuthOperationError>;
  warn: (message: string, cause: unknown) => void;
}

export function googleHost(options: GoogleHostOptions): GoogleHost {
  const lock = Semaphore.makeUnsafe(1);
  const unavailable = () => new Error(sourceText("error.backend.googleSignInUnavailable"));
  const registeredHost = () => {
    const hostId = options.hostId();
    const credential = hostId === null ? null : options.credential(hostId);
    return hostId === null || credential === null ? null : { hostId, credential };
  };

  const setUp = Effect.fn("GoogleSignIn.setUpHost")(
    function* (refusedCredential: string | null) {
      const current = registeredHost();
      if (current && current.credential !== refusedCredential) return current;
      if (!options.signedIn())
        return yield* Effect.fail(
          current ? unavailable() : new Error(sourceText("error.backend.googleSignInNeedsAccount")),
        );
      yield* options
        .register()
        .pipe(
          Effect.catch(({ cause }) =>
            Effect.sync(() => options.warn("This host could not be registered for the Google sign-in.", cause)),
          ),
        );
      const registered = registeredHost();
      if (!registered || registered.credential === refusedCredential) return yield* Effect.fail(unavailable());
      return registered;
    },
    (operation) => lock.withPermit(Effect.uninterruptible(operation)),
  );

  const issueTicket = Effect.fn("GoogleSignIn.issueTicket")(function* () {
    const host = yield* setUp(null);
    let issued = yield* Effect.result(options.issueTicket(host.hostId));
    if (Result.isFailure(issued) && hasAuthCode(issued.failure, "host_unauthorized")) {
      const replaced = yield* setUp(host.credential);
      issued = yield* Effect.result(options.issueTicket(replaced.hostId));
    }
    if (Result.isSuccess(issued)) return issued.success;
    options.warn("The host ticket for the Google sign-in is not available.", issued.failure.cause);
    return yield* Effect.fail(unavailable());
  });

  return {
    prepare: () => Effect.asVoid(setUp(null)),
    ticket: (signal) => Effect.runPromise(issueTicket(), { signal }),
  };
}
