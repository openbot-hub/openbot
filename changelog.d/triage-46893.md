### Fixed

- When a failed run is retried after its thread was archived, OpenBot now opens the thread and starts the run. Before,
  the run waited for good, and a routine skipped all its later runs.
