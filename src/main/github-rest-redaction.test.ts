import { randomBytes } from "node:crypto";
import { registerSecretValue, replaceSecretValueGroup } from "@openbot/logging";
import { Effect } from "effect";
import { describe, expect, it } from "vitest";
import type { WorkflowGitHubChange } from "../backend/workflows/workflow-github-api";
import type { GitHubFetch } from "./github-device-flow";
import { createGitHubRest } from "./github-rest";

const BOT_TOKEN = `ghs_${randomBytes(18).toString("hex")}`;
const USER_TOKEN = `ghu_${randomBytes(18).toString("hex")}`;
const REGISTERED = `pass-${randomBytes(18).toString("hex")}`;

const COMMENT: WorkflowGitHubChange = {
  action: "comment",
  repository: "openbot-e2e/app",
  number: 42,
  body: "Thanks",
  title: "",
  labels: [],
  people: [],
  reason: "completed",
  files: null,
};

function failureOf(fetch: GitHubFetch) {
  const api = createGitHubRest({
    fetch,
    tokens: () => Effect.succeed({ user: USER_TOKEN, bot: BOT_TOKEN }),
  });
  return Effect.runPromise(Effect.flip(api.change(COMMENT)));
}

const answer = (status: number, json: string) =>
  Promise.resolve(new Response(json, { status, headers: { "Content-Type": "application/json" } }));

describe("GitHub REST failures", () => {
  it("redacts tokens and registered secrets in GitHub's own message", async () => {
    registerSecretValue(REGISTERED);
    const failure = await failureOf(() =>
      answer(422, JSON.stringify({ message: `Validation failed: ${BOT_TOKEN} ${USER_TOKEN} ${REGISTERED}` })),
    );
    expect(failure.code).toBe("invalid");
    expect(failure.message).toContain("Validation failed");
    expect(failure.message).toContain("[redacted]");
    for (const secret of [BOT_TOKEN, USER_TOKEN, REGISTERED]) expect(failure.message).not.toContain(secret);
  });

  it("keeps no part of a failed request in the step's message", async () => {
    const failure = await failureOf((_url, init) =>
      Promise.reject(new Error(`connect failed: ${new Headers(init.headers).get("Authorization")}`)),
    );
    expect(failure.code).toBe("unreachable");
    expect(failure.message).not.toContain(BOT_TOKEN);
    expect(failure.message).not.toContain("connect failed");
  });

  it("does not show a body that is not GitHub's message", async () => {
    const failure = await failureOf(() => answer(400, JSON.stringify({ errors: [{ token: BOT_TOKEN }] })));
    expect(failure.code).toBe("invalid");
    expect(failure.message).not.toContain(BOT_TOKEN);
    expect(failure.message).toContain("HTTP 400");
  });

  it("redacts registered secrets, saved login passwords, and key formats before sending outbound changes", async () => {
    registerSecretValue(REGISTERED);
    const savedPassword = `VaultPass-${randomBytes(8).toString("hex")}`;
    replaceSecretValueGroup("github-rest-outbound-test", [
      { values: [savedPassword], allowShort: true, onlyBeforePublish: true },
    ]);
    try {
      const sent: { url: string; body: unknown }[] = [];
      const api = createGitHubRest({
        fetch: (url, init) => {
          sent.push({ url, body: init.body ? JSON.parse(String(init.body)) : null });
          if (url.endsWith("/issues")) {
            return answer(201, JSON.stringify({ number: 7, html_url: "https://github.com/openbot-e2e/app/issues/7" }));
          }
          return answer(201, JSON.stringify({ id: 9, html_url: "https://github.com/openbot-e2e/app/issues/42#c9" }));
        },
        tokens: () => Effect.succeed({ user: USER_TOKEN, bot: BOT_TOKEN }),
      });

      await Effect.runPromise(
        api.change({
          ...COMMENT,
          body: `Leaked ${REGISTERED} ${savedPassword} ${BOT_TOKEN}`,
        }),
      );
      await Effect.runPromise(
        api.change({
          action: "issue.create",
          repository: "openbot-e2e/app",
          number: null,
          title: `Issue with ${savedPassword}`,
          body: `Details ${REGISTERED}`,
          labels: [BOT_TOKEN, `tag:${savedPassword}`],
          people: [],
          reason: "completed",
          files: null,
        }),
      );

      const serialized = JSON.stringify(sent);
      for (const secret of [REGISTERED, savedPassword, BOT_TOKEN]) expect(serialized).not.toContain(secret);
      expect(serialized).toContain("[redacted]");
    } finally {
      replaceSecretValueGroup("github-rest-outbound-test", []);
    }
  });
});
