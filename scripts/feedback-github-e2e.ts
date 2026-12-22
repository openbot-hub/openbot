import assert from "node:assert/strict";
import { generateKeyPairSync } from "node:crypto";
import { mkdirSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { FEEDBACK_REPOSITORY } from "@openbot/contracts/feedback";
import { Effect } from "effect";
import { feedbackOwner } from "../apps/auth-api/src/server/feedback-owner";
import { GitHubInstallationTokens } from "../apps/auth-api/src/server/github-installation-tokens";

const repo = FEEDBACK_REPOSITORY;
const repoUrl = `https://api.github.com/repos/${repo}`;
const key = generateKeyPairSync("rsa", { modulusLength: 2048 })
  .privateKey.export({ format: "pem", type: "pkcs8" })
  .toString();
const owner = await Effect.runPromise(feedbackOwner(key, "owner"));
const other = await Effect.runPromise(feedbackOwner(key, "other"));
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
  body: await Effect.runPromise(owner.mark("Report")),
  comments: 1,
};
const comments = [request];
const posted: string[] = [];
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
    assert.equal(init.method, "GET");
    if (url === `${repoUrl}/issues/17`) return Response.json(issue);
    if (url.startsWith(`${repoUrl}/issues/17/comments?`)) return Response.json(comments);
    throw new Error("Unexpected request");
  },
});
const check = (sender = owner) => Effect.runPromise(github.feedbackFollowUp(repo, 17, sender.sentBy));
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
const out = resolve(".openbot-build/feedback-github-e2e");
mkdirSync(out, { recursive: true });
writeFileSync(
  resolve(out, "report.json"),
  JSON.stringify(
    {
      verifiedRequest: true,
      ownReportComments: posted.length,
      otherReporterCommentRefused: true,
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
