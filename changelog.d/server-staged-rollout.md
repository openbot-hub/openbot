### Changed

- Hosted, self-installed Linux, and container servers now follow the staged update rollout
  (`stagingPercentage`) and pause when a release is stopped, just like the desktop app. A manual
  update check in Server Settings > Updates, `sudo openbot update`, or turning on Early access gets
  a rolling-out release immediately while it is not paused. Before, all servers downloaded a new
  release within 6 hours regardless of the rollout percentage.
