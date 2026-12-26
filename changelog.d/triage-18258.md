### Fixed

- Grok no longer runs your Claude Code hooks in OpenBot. Before, OpenBot's short Grok model checks
  ran them, so a hook that shows a desktop alert (for example "finished · grok") fired many times,
  also when no agent used Grok. To run these hooks in Grok agent turns again, add `hooks = true`
  under `[compat.claude]` in `~/.grok/config.toml`. Grok's own hooks are not changed. The same
  applies to Cursor hooks, if you turned them on in Grok. On a joined server, the server must also
  be on this version.
