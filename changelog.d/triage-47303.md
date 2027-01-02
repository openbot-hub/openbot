### Fixed

- On Windows, a subagent that runs on ChatGPT can now read files and run commands when its job only
  reviews or researches, or when its agent has Workspace only access. Before, each command was refused
  with "blocked by policy", and the subagent could not read a file. When Codex has no Windows sandbox, or
  its administrator setup is not complete, OpenBot now uses the Codex sandbox that needs no administrator
  for these jobs. This sandbox protects less than the one with the administrator setup. OpenBot does not
  change your Codex settings, and it keeps a Codex sandbox that is ready.
