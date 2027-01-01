### Fixed

- When you change a custom provider while OpenCode works, "Compact now" no longer says that the endpoint
  was removed and that you must choose another model. It says that OpenCode restarts when its running
  tasks end, and that you can try again then.
- After such a change, automatic compaction waits for the restart. Before, it failed, and two failures in
  a row stopped automatic compaction of the chat.
- An agent with its own OpenCode process, for example one with its own account, answers after such a change
  when that process starts. Before, its message failed.
