### Fixed

- When Codex live voice stops because the sign-in was refused or a limit was reached, the message now
  says so and tells you what to do next. Before, it said only "Authentication failed" or "Too many
  requests". With a joined server, the server must also be on the new version.
- The provider log now keeps the reason when Codex live voice cannot start or stops with an error, with
  secrets hidden. Before, no log file had the reason.
