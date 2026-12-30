### Fixed

- A scheduled routine run no longer fails at once when OpenBot cannot open the agent's folder for a
  moment, for example while a disk reconnects. OpenBot tries again for about one minute. If the folder
  stays unavailable, the failed run says what to do next. On a joined server, the server must also be on
  the new version.
