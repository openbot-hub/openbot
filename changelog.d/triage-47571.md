### Fixed

- An agent that waits for a routine with a check script now learns that a check with nothing new does not continue
  the wait, and that the script must report when the work is done. Before, OpenBot told the agent that the next run
  always continues the wait, so the wait could stay open after the work was done.
