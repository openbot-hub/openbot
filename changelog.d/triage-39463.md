### Fixed

- When several Claude agents start at the same time on Linux or macOS, for example for routines that
  are due at the same minute, OpenBot now starts their programs one after the other and does other
  work between two starts. Before, it started all of them in one go, and the app and the server did
  not answer until the last one had started. On a joined server, that server must also be on the new
  version.
- The end of an agent's turn no longer becomes slower as the history of your channels grows. Before,
  OpenBot read each finished channel task again after each turn, which could stop the app for a second
  or more with thousands of tasks. On a joined server, that server must also be on the new version.
