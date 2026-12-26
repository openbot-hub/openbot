### Fixed

- When a local script reads a routine with `openbot-cli routine list --json` and saves its text again, OpenBot no longer
  saves `[redacted-email]` or `[redacted]` over the real email address or key. It refuses the update, says what to do,
  and does not change the routine. `routine list` now shows which routines have hidden text. The same check for agent
  instructions now also works when the instructions contain the word `[redacted]` themselves.
