### Fixed

- Keep the safety hooks of a Claude skill on after a pause. When a skill has its own hooks, such as a
  guard that blocks risky commands, they now also work after a chat was idle, after OpenBot restarts
  and after a background compaction. Before, they stopped with no message.
