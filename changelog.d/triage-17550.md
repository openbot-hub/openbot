### Fixed

- On Windows, a ChatGPT agent with Workspace only no longer asks for approval for each command and file
  change in its own folders. When Codex has no Windows sandbox, or its administrator setup is not
  complete, OpenBot now uses the Codex sandbox that needs no administrator. Before, the agent asked
  also for simple reads, or its commands failed and Windows asked for an administrator again and again.
  This sandbox protects less than the one with the administrator setup. OpenBot does not change your
  Codex settings, and it keeps a Codex sandbox that is ready.
