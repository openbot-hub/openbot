---
name: merge-as
description: Switch the current branch to a second GitHub account. Sign in to that account with gh, make it the author of the developer's commits, and save it for the branch, so the ship and babysit skills use it. Never merges. Use only when the user types /merge-as with an account name.
disable-model-invocation: true
---

# Merge as

`/merge-as <account>` gives the current branch to the GitHub account
`<account>`. It signs in, changes the commit author, and saves the account for
this branch. The skills that open, review and merge the pull request then use
that account.

This skill never merges, approves, or opens a pull request. For that, the user
runs `ship` or `smoke-and-ship` after it.

When the user invokes this skill, they approve one author rewrite of this
branch and one `--force-with-lease` push of it. The owner of `<account>` gives
their consent for this branch when they approve the sign-in. Never ask for
their password or token.

In the commands below, write the real values in place of `<...>`. Do not keep
them in shell variables: a later command does not see them.

- `<branch>`: `git branch --show-current`. Stop when it is `main`.
- `<folder>`: `~/.config/gh-<account>-<branch>`, with `-` for each `/` in the
  branch name.

## Step 1: Sign in

Each branch has its own sign-in folder. Other sessions on this computer use the
default account at the same time. Never run `gh auth switch` to the second
account, and never sign out the default account.

1. Write down the default account: `gh api user --jq .login`.
2. Run `GH_CONFIG_DIR=<folder> gh api user --jq .login`. When it prints
   `<account>`, the owner already signed in for this branch. Go to item 6. Do
   not use the sign-in of a different branch.
3. Start the sign-in in the background:

```
mkdir -p <folder> && chmod 700 <folder>
GH_CONFIG_DIR=<folder> BROWSER=true gh auth login --hostname github.com \
  --git-protocol https --skip-ssh-key --insecure-storage --web \
  </dev/null ><folder>/login.log 2>&1
```

   `--insecure-storage` keeps the token as plain text in this private folder.
   The system keychain is shared by all folders, so a second sign-in there can
   change the default account.
4. Read the link and the one-time code from `<folder>/login.log`. Show both to
   the user before you wait, and say that the browser must be signed in as
   `<account>`. The code expires after 15 minutes.
5. When the command ends, delete `<folder>/login.log`. When the sign-in is not
   possible or expires, stop and give the reason. Change nothing else.
6. `GH_CONFIG_DIR=<folder> gh api user --jq .login` must print `<account>`. For
   a different account, sign out of `<folder>` and stop.
7. `gh api user --jq .login` must still print the default account. If not, run
   `gh auth switch --user <default account>` and check again.
8. `gh api repos/openbot-hub/openbot/collaborators/<account>/permission --jq .permission`
   must print `write` or `admin`. If not, stop.

## Step 2: Change the author

Change only the commits of the developer who runs this skill. When a commit has
another person as its author, keep it and name it in the report.

1. Confirm that `git status --short` prints nothing. Run `git fetch origin main`.
2. Get the head on GitHub: `git ls-remote origin refs/heads/<branch>`. When it
   prints a SHA that is not `git rev-parse HEAD`, stop and ask.
3. List the commits: `git log --format='%h %an <%ae>' origin/main..HEAD`. When
   `<account>` is already the author of each commit of the developer, go to
   Step 3.
4. Get `<email>`, the public address of the account. Do not use a private
   address: `gh api users/<account> --jq '"\(.id)+\(.login)@users.noreply.github.com"'`.
5. Write down `<old-sha>`: `git rev-parse HEAD`.
6. Rewrite the author. The files, the messages and the committer do not change,
   and merge commits stay:

```
FILTER_BRANCH_SQUELCH_WARNING=1 git filter-branch -f --env-filter '
  if [ "$GIT_AUTHOR_EMAIL" = "<developer email>" ]; then
    export GIT_AUTHOR_NAME="<account>" GIT_AUTHOR_EMAIL="<email>"
  fi' origin/main..HEAD
```

7. Compare the two histories. `git rev-parse HEAD` must not be `<old-sha>`, and
   this command must print nothing:

```
diff <(git log --format='%T %B' origin/main..<old-sha>) <(git log --format='%T %B' origin/main..HEAD)
```

   If not, run `git reset --keep <old-sha>` and stop.
8. When the branch is on GitHub, push it with a lease:
   `GH_CONFIG_DIR=<folder> git push --force-with-lease=refs/heads/<branch>:<old-sha> origin HEAD:refs/heads/<branch>`.
   When the lease fails, another person pushed. Stop and ask. When the branch
   is not on GitHub, do not push: `ship` does it.

## Step 3: Save the account for the branch

```
git config branch.<branch>.mergeAs <account>
git config branch.<branch>.mergeAsEmail <email>
git config branch.<branch>.mergeAsFolder <folder>
```

Then stop and give the report. Do not start `ship` unless the user asked for it
in the same message.

## Use the account

This section is for each skill that commits, pushes, or uses `gh` on a branch
with a saved account, until the pull request is merged.

1. Read the three values with `git config --get-regexp '^branch\.<branch>\.mergeas'`.
2. Run `GH_CONFIG_DIR=<folder> gh api user --jq .login`. When it does not print
   `<account>`, stop and ask the user to run `/merge-as <account>` again. Do
   not use the default account.
3. Put `GH_CONFIG_DIR=<folder>` before each `gh` command and each `git push`.
   Do not export it.
4. Put `GIT_AUTHOR_NAME=<account> GIT_AUTHOR_EMAIL=<email>` before each
   `git commit` and `git merge`.
5. Approve the pull request only when the user asked for an approval. GitHub
   refuses an approval from the account that opened the pull request: then skip
   it and say so. Approve the head SHA immediately before the merge, when each
   merge condition is true:

```
GH_CONFIG_DIR=<folder> gh api -X POST repos/openbot-hub/openbot/pulls/<pr>/reviews \
  -f commit_id=<head-sha> -f event=APPROVE -f body='<text>' --jq '{state, user: .user.login}'
```

   In the text, write what was checked and what was not checked. The approval
   is not an independent review when the same agent wrote the change. Do not
   call it one.
6. After the merge, read the author on `main`:
   `gh api repos/openbot-hub/openbot/commits/<merge-sha> --jq .author.login`.
   Then remove the account as "Remove the account" says.

## Remove the account

Do this after the merge, or when the user asks to stop the use of the account:

```
GH_CONFIG_DIR=<folder> gh auth logout --hostname github.com --user <account>
git config --unset branch.<branch>.mergeAs
git config --unset branch.<branch>.mergeAsEmail
git config --unset branch.<branch>.mergeAsFolder
```

## Report format

| Step | Result | Evidence |
| --- | --- | --- |
| Sign-in | new / already done for this branch | active account, default account |
| Author | changed / already correct | old SHA, new SHA |
| Saved | yes | branch name |

Then state:

- the commits of other people that did not change;
- the author on `main` after a squash merge. It is the account that opens the
  pull request. When a different account already opened it, `<account>` is only
  a co-author;
- the next command: `/ship` or `/smoke-and-ship`.
