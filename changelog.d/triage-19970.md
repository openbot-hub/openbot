### Fixed

- When a channel task stops at the handoff limit, Continue no longer starts a failed subtask again after another subtask has replaced it. Before, the old subtask and its replacement both ran. On a joined server, the server must also be on the new version.
- A channel task now finishes when the replacement of a failed subtask finishes. Before, it kept waiting for the failed subtask.
- A failed channel subtask now keeps its own reason when the task stops at the handoff limit.
