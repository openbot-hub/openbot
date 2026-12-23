---
name: merge-as
description: Merge an open pull request with a second GitHub account. Sign in to that account with gh, make it the author of the developer's commits, wait for CI and the NorbiAI review, approve, and squash-merge. Use only when the user types /merge-as or $merge-as with an account name.
disable-model-invocation: true
---

# Merge as

`/merge-as <account> [<pr>]` finishes one open pull request with the GitHub
account `<account>`. Without `<pr>`, use the pull request of the current
branch. Work in the current thread: its context has the test results and the
items that nobody checked.

When the user invokes this skill, they approve these actions for this pull
request only:

- one or more author rewrites, each with one `--force-with-lease` push;
- an approval and a squash merge from `<account>`, when each check below passes.

The owner of `<account>` gives their consent when they approve the sign-in.
Never ask for their password or token.

The approval on the pull request is not an independent review when the same
agent wrote the change. Do not call it one in the review text or the report.

## Before you start

1. Read the pull request:
   `gh pr view <pr> --json number,state,isDraft,author,headRefName,headRefOid,baseRefName,isCrossRepository,commits,files`.
   Stop when it is not open, is a draft, comes from a fork, or does not have
   the base `main`. When the branch has no pull request, stop and name the
   `ship` skill.
2. Check out the head branch in this worktree. Confirm that `git status` is
   clean and that `HEAD` is `headRefOid`.
3. Stop and ask when the change touches a database migration, `AGENTS.md`,
   secret redaction, or the renderer-to-main trust boundary. A person must
   review it.
4. Write down the default account: `gh api user --jq .login`.

## Step 1: Sign in

Keep the second account in its own folder. Other sessions on this computer
use the default account at the same time. Never run `gh auth switch` to the
second account, and never sign out an account.

```
AS=~/.config/gh-<account>
GH_CONFIG_DIR=$AS gh api user --jq .login
```

When this prints `<account>`, the saved sign-in is valid. Go to the checks
below. If not, start the sign-in in the background:

```
mkdir -p "$AS" && chmod 700 "$AS"
GH_CONFIG_DIR=$AS BROWSER=true timeout 960 gh auth login --hostname github.com \
  --git-protocol https --skip-ssh-key --insecure-storage --web \
  </dev/null >"$AS/login.log" 2>&1
```

`--insecure-storage` keeps the token as plain text in this private folder. The
system keychain is shared by all folders, so a second sign-in there can change
the default account.

Read the link and the one-time code from `login.log`. Show both to the user
before you wait, and say that the browser must be signed in as `<account>`.
The code expires after 15 minutes. When the command ends, delete `login.log`.
When the sign-in is not possible or expires, stop and give the reason.

Do these checks each time:

1. `GH_CONFIG_DIR=$AS gh api user --jq .login` prints `<account>`. For a
   different account, stop.
2. `gh api user --jq .login` still prints the default account. If not, run
   `gh auth switch --user <default account>` and check again.
3. `gh api repos/openbot-hub/openbot/collaborators/<account>/permission --jq .permission`
   prints `write` or `admin`. If not, stop.

Put `GH_CONFIG_DIR=$AS` before each command that must use the second account.
Do not export it: the push uses the default account.

## Step 2: Change the author

Change only the commits of the developer who runs this skill. When a commit
has another person as its author, keep it and name it in the report.

1. Run `git fetch origin main`. List the commits with
   `git log --format='%h %an <%ae>' origin/main..HEAD`. When `<account>` is
   already the author of each commit of the developer, go to Step 3.
2. Get the public address of the account. Do not use a private address:
   `gh api users/<account> --jq '"\(.id)+\(.login)@users.noreply.github.com"'`.
3. Rewrite the author. The files, the messages and the committer do not
   change, and merge commits stay:

```
OLD=$(git rev-parse HEAD)
FILTER_BRANCH_SQUELCH_WARNING=1 OLD_EMAIL='<developer address>' \
NEW_NAME='<account>' NEW_EMAIL='<public address>' \
git filter-branch -f --env-filter '
  if [ "$GIT_AUTHOR_EMAIL" = "$OLD_EMAIL" ]; then
    export GIT_AUTHOR_NAME="$NEW_NAME" GIT_AUTHOR_EMAIL="$NEW_EMAIL"
  fi' origin/main..HEAD
```

4. Compare the two histories. The `diff` must print nothing:

```
diff <(git log --format='%T %B' origin/main..$OLD) <(git log --format='%T %B' origin/main..HEAD)
```

   When it prints a difference, run `git reset --keep $OLD` and stop.
5. Push with a lease on the old head:
   `git push --force-with-lease=refs/heads/<branch>:$OLD origin HEAD:refs/heads/<branch>`.
   When the lease fails, another person pushed. Stop and ask.

## Step 3: Wait for the checks

The push starts CI and the NorbiAI review again. Do "While you wait", Gate 3
and Gate 4 of the `ship` skill. The `pull_request` runs can start some minutes
after the push.

Make each fix commit with `--author='<account> <public address>'`, so Step 2
is not necessary again.

## Step 4: Decide

Read the full diff again on the current head. Approve and merge only when all
of these are true on that same SHA:

- `mergeStateStatus` is `CLEAN`.
- `Check` and `NorbiAI review` are success, and no check failed.
- No finding and no review conversation is open.
- The tests in this thread show that the change works. An item that nobody
  could check is permitted when the pull request names it.

If not, stop. Do not approve. Give the reason.

## Step 5: Approve and merge

Merge immediately after the approval. `--match-head-commit` stops the merge
when a new push arrived. When the approval fails, do not merge.

```
GH_CONFIG_DIR=$AS gh api -X POST repos/openbot-hub/openbot/pulls/<pr>/reviews \
  -f commit_id=<head-sha> -f event=APPROVE -f body='<text>' --jq '{state, user: .user.login}'
GH_CONFIG_DIR=$AS gh pr merge <pr> --squash --match-head-commit <head-sha>
```

- In the review text, write one or two sentences: what was checked and what
  was not checked.
- GitHub refuses an approval from the account that opened the pull request.
  When `<account>` opened it, skip the approval and merge. `main` does not
  need an approval.
- Do not use `--admin`. When the merge fails, stop and give the message.

## After the merge

1. Confirm `MERGED` with `gh pr view <pr> --json state,mergedBy,mergeCommit`.
2. Read the author on `main`:
   `gh api repos/openbot-hub/openbot/commits/<merge-sha> --jq .author.login`.
   A squash merge makes the account that opened the pull request the author.
   `<account>` is then a co-author. Do not rewrite `main`. To make `<account>`
   the author on `main`, it must open the pull request.
3. Confirm that `gh api user --jq .login` prints the default account.

## Report format

| Step | Result | Evidence |
| --- | --- | --- |
| Sign-in | saved / new, active account | account name |
| Author | changed / already correct | head SHA |
| CI and NorbiAI | success | run link |
| Approval | done / skipped, with the reason | account name |
| Merge | merged | merge SHA, author on `main` |

Then list the items that nobody checked. Tell the user that the sign-in stays
in `~/.config/gh-<account>`, and give the command that removes it:

```
GH_CONFIG_DIR=~/.config/gh-<account> gh auth logout --hostname github.com --user <account>
```
