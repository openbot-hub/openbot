import { FEEDBACK_REPOSITORY } from "@openbot/contracts/feedback";
import { Effect } from "effect";
import { createRemoteJWKSet, type JWTVerifyGetKey, jwtVerify } from "jose";
import { decodeBase64Url, deriveSecret, encodeBase64Url, hmacSha256 } from "./crypto";
import { GitHubInstallationTokensError } from "./github-installation-tokens";

export const FEEDBACK_REPORTERS_URL = "https://api.openbot.run/v1/feedback/reporters";

const TOKEN = /^[A-Za-z0-9_-]{59}$/u;
const PERSON_LABEL = "openbot/feedback-reporter/person/v1";
const KEY_LABEL = "openbot/feedback-reporter/key/v1";
const NONCE_BYTES = 12;
const PERSON_BYTES = 16;
const MAX_MARKS = 1_000;
const GITHUB_ISSUER = "https://token.actions.githubusercontent.com";
const COUNTING_WORKFLOW = `${FEEDBACK_REPOSITORY}/.github/workflows/xardas-triage.yml@refs/heads/main`;

const unavailable = () => new GitHubInstallationTokensError(503, "feedback_unavailable", "Feedback is not available.");

export const feedbackReporters = Effect.fn("FeedbackReporters.create")(function* (secret: string) {
  const personKey = yield* deriveSecret(secret, PERSON_LABEL).pipe(Effect.mapError(unavailable));
  const rawKey = yield* deriveSecret(secret, KEY_LABEL).pipe(Effect.mapError(unavailable));
  const key = yield* Effect.tryPromise({
    try: () => crypto.subtle.importKey("raw", decodeBase64Url(rawKey), "AES-GCM", false, ["encrypt", "decrypt"]),
    catch: unavailable,
  });
  const read = (token: string) =>
    Effect.tryPromise(async () => {
      const bytes = decodeBase64Url(token);
      const person = await crypto.subtle.decrypt(
        { name: "AES-GCM", iv: bytes.subarray(0, NONCE_BYTES) },
        key,
        bytes.subarray(NONCE_BYTES),
      );
      return encodeBase64Url(new Uint8Array(person));
    }).pipe(Effect.orElseSucceed(() => null));
  return {
    mark: Effect.fn("FeedbackReporters.mark")(function* (body: string, userId: string) {
      const hash = yield* hmacSha256(personKey, userId).pipe(Effect.mapError(unavailable));
      const iv = crypto.getRandomValues(new Uint8Array(NONCE_BYTES));
      const person = decodeBase64Url(hash).subarray(0, PERSON_BYTES);
      const sealed = yield* Effect.tryPromise({
        try: () => crypto.subtle.encrypt({ name: "AES-GCM", iv }, key, person),
        catch: unavailable,
      });
      const token = new Uint8Array(NONCE_BYTES + sealed.byteLength);
      token.set(iv);
      token.set(new Uint8Array(sealed), NONCE_BYTES);
      return `${body}\n\n<!-- openbot-feedback-reporter:${encodeBase64Url(token)} -->`;
    }),
    count: Effect.fn("FeedbackReporters.count")(function* (marks: readonly string[]) {
      const people = yield* Effect.forEach([...new Set(marks)], read, { concurrency: 16 });
      const known = people.filter((person) => person !== null);
      return new Set(known).size + people.length - known.length;
    }),
  };
});

export function parseReporterMarks(value: unknown): string[] | null {
  if (!Array.isArray(value) || value.length < 1 || value.length > MAX_MARKS) return null;
  const marks: string[] = [];
  for (const mark of value) {
    if (typeof mark !== "string" || !TOKEN.test(mark)) return null;
    marks.push(mark);
  }
  return marks;
}

let githubKeys: JWTVerifyGetKey | null = null;

function currentGithubKeys() {
  githubKeys ??= createRemoteJWKSet(new URL(`${GITHUB_ISSUER}/.well-known/jwks`), { timeoutDuration: 5_000 });
  return githubKeys;
}

export const countsReporters = Effect.fn("FeedbackReporters.countsReporters")(function* (
  request: Request,
  keys: JWTVerifyGetKey = currentGithubKeys(),
) {
  const token = /^Bearer (\S+)$/u.exec(request.headers.get("Authorization") ?? "")?.[1];
  if (!token) return false;
  return yield* Effect.tryPromise(() =>
    jwtVerify(token, keys, { issuer: GITHUB_ISSUER, audience: FEEDBACK_REPORTERS_URL, algorithms: ["RS256"] }),
  ).pipe(
    Effect.map(
      ({ payload }) =>
        payload.repository === FEEDBACK_REPOSITORY &&
        payload.ref === "refs/heads/main" &&
        payload.workflow_ref === COUNTING_WORKFLOW,
    ),
    Effect.orElseSucceed(() => false),
  );
});
