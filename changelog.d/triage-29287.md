### Fixed

- A Gemini routine run that has nothing new to report now ends at once, also when a command that it started still runs.
  The command runs on. Before, the run stayed "working" and the next run of that routine waited. On a joined server,
  the server must also be on the new version.
