### Fixed

- Let agents give a task that needs no tools to Claude on a computer where Claude has no sandbox, such
  as a Windows PC. Before, the task failed with a message about Workspace only, also when the agent had
  Full access. On a server, this needs the new version on the server.
