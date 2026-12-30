### Fixed

- When an agent sends a file to another agent or to a channel, OpenBot now looks for the file in the agent's workspace and
  then in Shared, as it does when the agent reads a file. Before, a short path such as `reports/may.pdf` could fail, or
  OpenBot could send a different file with the same path from the folder where the app runs. On a joined server, the
  server must also be on the new version.
