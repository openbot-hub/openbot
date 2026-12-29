### Fixed

- A channel routine set to "Skip this run" at the usage limit now runs on the automatic backup model of
  the agent when one is ready. Before, OpenBot canceled the run, also when the run itself reached the
  limit. With no ready backup model, the run is still skipped. On a joined server, the server must also be
  on the new version.
