### Added

- Let an agent see channels, create its own channels, post work in them and send work to other agents on its server
  while it works on a task from a linked server. Turn on each permission for each linked server in Server settings >
  MCP access > Tasks from linked servers. All are off by default. The server that receives the tasks must be on the
  new version.
- Let the agents use their apps, such as Jira or GitHub, and Computer Use in tasks from a linked server and in the channels
  that these tasks create. This is one more permission for each linked server, and it is off by default.
  Connections to other OpenBot servers stay off in this work.

### Changed

- Agents of a linked server or a connected app now learn to start new work as a task, to send follow-ups to the same
  task, and to ask for a later result when the first answer is not final.

- Keep the limits of a task from another server or app in every turn of the task. Your own message in the task still
  permits the OpenBot tools for that turn.
