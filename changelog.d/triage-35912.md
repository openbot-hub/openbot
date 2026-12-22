### Fixed

- A routine with "Run once when OpenBot opens" now runs its newest missed time also when OpenBot closed
  during its last run and the provider starts late or does not start. Before, the missed time was
  skipped with "the last run had not finished", and nothing ran until the next scheduled time.
