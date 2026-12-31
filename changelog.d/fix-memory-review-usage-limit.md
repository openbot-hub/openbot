### Fixed

- The memory review of an agent no longer runs on a model that is at its usage limit. It uses the agent's own model, or
  waits. When a usage limit stops a review, the next review reads the same messages again. Before, the agent did not
  learn from these messages. Thread titles, checks of finished work and channel summaries also skip a smaller model that
  is at its limit. On a joined server, the server must also be on the new version.
