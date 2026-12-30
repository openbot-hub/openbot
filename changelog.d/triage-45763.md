### Fixed

- A channel lead on a model that your own OpenCode provider lists through `discovery` now routes messages when that list
  is slow or does not load. Before, the channel stopped with "Routing failed", while the same agent answered in direct
  chat. The list must load one time first. On a joined server, the server must also be on the new version.
