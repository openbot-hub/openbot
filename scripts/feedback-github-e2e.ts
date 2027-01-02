import assert from "node:assert/strict";
import { generateKeyPairSync } from "node:crypto";
import { mkdirSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { FEEDBACK_REPOSITORY } from "@openbot/contracts/feedback";
import { Effect } from "effect";
import { createLocalJWKSet, exportJWK, generateKeyPair, SignJWT } from "jose";
import { feedbackOwner } from "../apps/auth-api/src/server/feedback-owner";
import {
  countsReporters,
  FEEDBACK_REPORTERS_URL,
  feedbackReporters,
  parseReporterMarks,
} from "../apps/auth-api/src/server/feedback-reporters";
import { GitHubInstallationTokens } from "../apps/auth-api/src/server/github-installation-tokens";

const repo = FEEDBACK_REPOSITORY;
const repoUrl = `https://api.github.com/repos/${repo}`;
const key = generateKeyPairSync("rsa", { modulusLength: 2048 })
  .privateKey.export({ format: "pem", type: "pkcs8" })
  .toString();
const owner = await Effect.runPromise(feedbackOwner(key, "owner"));
const other = await Effect.runPromise(feedbackOwner(key, "other"));
const reporters = await Effect.runPromise(feedbackReporters(key));
const reporterMark = async (userId: string) => {
  const body = await Effect.runPromise(reporters.mark("Report", userId));
  const token = /^Report\n\n<!-- openbot-feedback-reporter:([\w-]+) -->$/u.exec(body)?.[1];
  assert.ok(token);
  return token;
};
const [first, again, stranger] = await Promise.all(["owner", "owner", "other"].map(reporterMark));
assert.ok(first && again && stranger);
assert.notEqual(first, again);
const people = (...marks: string[]) => Effect.runPromise(reporters.count(marks));
assert.equal(await people(first, again), 1);
assert.equal(await people(first, again, stranger), 2);
assert.equal(await people(first, "A".repeat(59), "B".repeat(59)), 3);
assert.deepEqual(parseReporterMarks([first]), [first]);
for (const marks of [[], [first, "short"], [1], "marks", Array.from({ length: 1_001 }, () => first)])
  assert.equal(parseReporterMarks(marks), null);
const actions = await generateKeyPair("RS256");
const unknown = await generateKeyPair("RS256");
const keys = createLocalJWKSet({ keys: [{ ...(await exportJWK(actions.publicKey)), alg: "RS256" }] });
const workflow = `${FEEDBACK_REPOSITORY}/.github/workflows/xardas-triage.yml@refs/heads/main`;
const counts = async (
  claims: Record<string, string> = {},
  audience = FEEDBACK_REPORTERS_URL,
  signer = actions.privateKey,
) => {
  const token = await new SignJWT({
    repository: FEEDBACK_REPOSITORY,
    ref: "refs/heads/main",
    workflow_ref: workflow,
    ...claims,
  })
    .setProtectedHeader({ alg: "RS256" })
    .setIssuer("https://token.actions.githubusercontent.com")
    .setAudience(audience)
    .setExpirationTime("5m")
    .sign(signer);
  const request = new Request(FEEDBACK_REPORTERS_URL, { headers: { Authorization: `Bearer ${token}` } });
  return Effect.runPromise(countsReporters(request, keys));
};
assert.equal(await counts(), true);
assert.equal(await counts({ repository: "example/fork" }), false);
assert.equal(await counts({ ref: "refs/heads/other" }), false);
assert.equal(await counts({ workflow_ref: workflow.replace("xardas-triage", "ci") }), false);
assert.equal(await counts({}, "https://api.openbot.run"), false);
assert.equal(await counts({}, FEEDBACK_REPORTERS_URL, unknown.privateKey), false);
assert.equal(await Effect.runPromise(countsReporters(new Request(FEEDBACK_REPORTERS_URL), keys)), false);
const app = { login: "openbotgit[bot]" };
const request = {
  id: 39,
  author_association: "MEMBER",
  user: { login: "maintainer" },
  body: "What changed?\n<!-- openbot-request:regression -->",
};
const issue = {
  number: 17,
  html_url: `https://github.com/${repo}/issues/17`,
  user: app,
  state: "open",
  locked: false,
  repository_url: repoUrl,
  body: await Effect.runPromise(reporters.mark("Report", "owner").pipe(Effect.flatMap(owner.mark))),
  comments: 1,
};
let stateReason: string | null = null;
const comments = [request];
const posted: string[] = [];
let duplicateOf: { number: number; repository: { nameWithOwner: string } } | null = null;
const github = new GitHubInstallationTokens({
  clientId: "test",
  privateKey: key,
  fetch: async (url, init) => {
    if (url === `${repoUrl}/installation`) return Response.json({ id: 1 });
    if (url.endsWith("/installations/1/access_tokens"))
      return Response.json({ token: "local", expires_at: "2030-01-01T00:00:00Z" });
    if (url === `${repoUrl}/issues/17/comments` && init.method === "POST") {
      posted.push(JSON.parse(String(init.body)).body);
      return Response.json({ id: 50 });
    }
    if (url === "https://api.github.com/graphql")
      return Response.json({ data: { repository: { issue: { duplicateOf } } } });
    assert.equal(init.method, "GET");
    if (url === `${repoUrl}/issues/17`) return Response.json({ ...issue, state_reason: stateReason });
    if (url.startsWith(`${repoUrl}/issues/17/comments?`)) return Response.json(comments);
    throw new Error("Unexpected request");
  },
});
const read = (sender = owner) => Effect.runPromise(github.feedbackFollowUp(repo, 17, sender.sentBy));
const check = async (sender = owner) => (await read(sender)).followUp;
const status = async (sender = owner) => (await read(sender)).status;
assert.deepEqual(await check(), { id: 39, question: "regression" });
assert.equal(await check(other), null);
issue.repository_url = "https://api.github.com/repos/example/moved";
assert.equal(await check(), null);
issue.repository_url = repoUrl;
request.author_association = "NONE";
assert.equal(await check(), null);
request.author_association = "MEMBER";
request.body = "<!-- openbot-request:run commands -->";
assert.equal(await check(), null);
request.body = "<!-- openbot-request:steps -->";
comments.push({ id: 40, author_association: "NONE", user: app, body: await Effect.runPromise(owner.mark("Answer")) });
assert.equal(await check(), null);
comments.push({ ...request, id: 41 });
assert.deepEqual(await check(), { id: 41, question: "steps" });
issue.locked = true;
assert.equal(await check(), null);
const checkRefusal = async (sender = owner) => {
  const result = await Effect.runPromise(Effect.result(github.commentIssue(repo, 17, "answer", sender.sentBy)));
  assert.equal(result._tag, "Failure");
  assert.equal(result.failure.code, "issue_not_open");
};
await checkRefusal();
issue.locked = false;
await checkRefusal(other);
assert.deepEqual(posted, []);
const commented = await Effect.runPromise(github.commentIssue(repo, 17, "answer", owner.sentBy));
assert.equal(commented.number, 17);
assert.deepEqual(posted, ["answer"]);
issue.state = "closed";
await checkRefusal();
assert.equal(await check(), null);
assert.equal(await status(), null);
stateReason = "not_planned";
assert.equal(await status(), null);
stateReason = "duplicate";
assert.deepEqual(await status(), { kind: "known", original: null });
duplicateOf = { number: 5, repository: { nameWithOwner: repo } };
assert.deepEqual(await status(), { kind: "known", original: 5 });
assert.equal(await status(other), null);
duplicateOf = { number: 5, repository: { nameWithOwner: "example/private" } };
assert.deepEqual(await status(), { kind: "known", original: null });
stateReason = "completed";
assert.deepEqual(await status(), { kind: "done", version: null });
const mark = "Fixed in 0.94.0.\n\n<!-- xardas:fixed-in 0.94.0 -->";
comments.push({ id: 60, author_association: "NONE", user: { login: "stranger" }, body: mark });
assert.deepEqual(await status(), { kind: "done", version: null });
comments.push({ id: 61, author_association: "NONE", user: { login: "github-actions[bot]" }, body: mark });
assert.deepEqual(await status(), { kind: "done", version: "0.94.0" });
issue.state = "open";
assert.deepEqual(await status(), { kind: "open" });
const out = resolve(".openbot-build/feedback-github-e2e");
mkdirSync(out, { recursive: true });
writeFileSync(
  resolve(out, "report.json"),
  JSON.stringify(
    {
      verifiedRequest: true,
      ownReportComments: posted.length,
      otherReporterCommentRefused: true,
      samePersonCountedOnce: true,
      countOnlyForTriageWorkflow: true,
      statuses: ["open", "known", "known with original", "done", "done with version", "not planned", "other reporter"],
      ignored: [
        "outside reporter",
        "moved issue",
        "untrusted comment",
        "unknown question",
        "answered",
        "locked",
        "closed",
      ],
    },
    null,
    2,
  ),
);
process.stdout.write(`PASS ${out}/report.json\n`);
