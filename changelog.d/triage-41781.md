### Fixed

- Usage now counts all the tokens of each Hermes reply. Before, the first replies after a pause, a restart, /new or a model
  change were counted too low or as 0, and the input tokens of most replies were missing. Replies from before this
  version keep their old counts. A joined server must be on the new version.
