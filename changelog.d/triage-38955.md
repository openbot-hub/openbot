### Fixed

- OpenBot no longer asks an agent again and again for work that is done after its automatic check read a result wrongly.
  The next check now sees the results of the earlier steps, so it can correct the mistake. Before, the agent could repeat
  "I checked again" many times. A joined server must also be on the new version.
