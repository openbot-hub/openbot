### Changed

- Turn on "Use my Claude Code setup" by default so Claude agents load your Claude Code plugins, skills, hooks, and `CLAUDE.md` out of the box. You can still turn it off in Settings > Providers > Claude.
- Default Claude Opus 5.6 and Claude Sonnet 5.6 fallback entries to high reasoning effort to match live model discovery.

### Fixed

- Load skills from `~/.claude/skills` on added Claude accounts and local servers when "Use my Claude Code setup" is on.
- Stop OpenBot's Claude skill overrides from disabling a user, workspace-only, added-folder, `~/.agents/skills`, or enabled-plugin skill of the same name (such as `design`).
