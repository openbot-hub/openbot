### Fixed

- OpenCode agents now stop less often with "OpenCode could not save this turn in its own storage" when
  several agents work at the same time. Before, each new chat with Computer Use or an MCP server that
  runs a command could save one more copy of the tool list in OpenCode's database, and many copies slowed
  down the other agents. OpenBot now uses the same address again, so OpenCode keeps one copy. It also
  removes old copies when it starts. With many old copies, OpenCode agents can start later one time, by
  3 minutes at most. Your chats stay. For a joined server, update the server to get this fix.
