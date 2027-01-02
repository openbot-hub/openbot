### Fixed

- Stop an agent that repeats the same step again and again after its background command ends. Before, the agent
  could go on for a long time after its channel task was complete, and fill the channel with its comments.
