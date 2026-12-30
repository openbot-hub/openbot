### Fixed

- On Windows, when OpenBot runs as administrator, an agent no longer says that an app did not open when the result is
  not known. It now looks for the app before it tries again. Before, the agent could open the same app two times.
