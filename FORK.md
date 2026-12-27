# Maintain the internal OpenBot fork

`202c2e3621` reports 0.96.8 and includes 37 commits after `v0.96.7` (`d762e93028`).
Last synced upstream commit: `adc6f6f1a8` (42 commits from `openbot-hub/openbot` `main` on 2026-12-27).
Keep each internal change in a separate commit. Record the blocked service, its entry points and a test here.
Use the [internal mode plan and acceptance matrix](INTERNAL-MODE.md) before and after each upstream update.

## Update from the source

Keep `origin` for the fork. In a new clone only, set up the source remote:

```sh
git remote add -t main --no-tags upstream https://github.com/openbot-hub/openbot.git
git remote set-url --push upstream DISABLED
```

Commit your work first. Stop if `git status --short` shows files or a command fails.
Run each step separately. Use a new branch for each update.

```sh
git status --short
git switch main
git pull --ff-only origin main
git fetch upstream
git log --oneline --left-right HEAD...upstream/main
git diff --stat HEAD...upstream/main
git switch -c "sync/upstream-$(git rev-parse --short upstream/main)"
git merge --no-ff --no-commit upstream/main
```

If Git reports no changes, return to `main`. For conflicts, use `git status`, edit each file and stage it with `git add`. To cancel a pending merge, use `git merge --abort`.
Review `git diff --cached`, especially install scripts, migrations, automatic updates and network calls. Check `.nvmrc` and `packageManager` again. Run the checks below. Confirm that disabled features stay hidden and make no requests on startup or in the background.

After the checks pass, run `git commit`, then `git push -u origin HEAD`. Open a PR to the fork's `main`. Use a merge commit to keep upstream history. If checks fail, keep `main` unchanged. To undo a published merge, use `git revert -m 1 <merge-sha>` on a new branch after checking the first parent.

**Before you use real data**, quit OpenBot and back up the entire profile, including `openbot.db`. Migrations are irreversible. A Git revert cannot restore data.

## Run and build on this Intel Mac

From the repository root, install tools once with `npm install --prefix .openbot-build/tools --no-save node@24 bun@1.4.2`.
In each shell, run `export PATH="$PWD/.openbot-build/tools/node_modules/.bin:$PATH"`.
Run `bun install --frozen-lockfile` after updates and `bun run dev:bootstrap` once per new worktree.

Start with `bun run dev`. In a second shell run `bun run dev:wait`, check the window, then run `bun run dev:stop`. If Keychain blocks startup, stop the stack and use the [test wrapper](docs/development-environment.md) only with an isolated test profile and no real credentials.

Run `bun run package`. This local build leaves two Intel terminal files unsigned. For this build only, sign those files and check the app. Skip signing if upstream already signed them. This procedure does not notarize the app for distribution.

```sh
pty=dist/mac/OpenBot.app/Contents/Resources/app.asar.unpacked/node_modules/@lydell/node-pty-darwin-x64
codesign -s - "$pty/pty.node"
codesign -s - "$pty/spawn-helper"
bun run verify:package
```
