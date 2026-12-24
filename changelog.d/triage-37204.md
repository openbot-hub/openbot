### Fixed

- Agent links to Windows files and folders whose name starts with a dot, such as `client\.env.local`,
  now open in more cases. Before, OpenBot could join the folder and the file name and say that
  "client.env.local" was not found.
