### Fixed

- A browser tab no longer stays blocked when its page crashes again, or stops answering, after OpenBot loads it again.
  Before, each later browser action on that tab waited 2 minutes and then failed with "An earlier action on this tab
  did not finish". Now OpenBot stops the wait after 10 seconds and the next action runs. On a joined server, the
  server must also be on the new version.
