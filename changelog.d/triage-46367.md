### Fixed

- On Windows, new messages to agents wait while the computer has almost no free memory, and start by
  themselves when memory is free. The chat says why they wait. OpenBot also closes idle agent sessions
  and idle browser tabs, and stops background work that shows no output for a long time. New browser
  tabs do not open until memory is free. Before, all agents started at the same time, which could make
  the computer slower. Macs already did this.
