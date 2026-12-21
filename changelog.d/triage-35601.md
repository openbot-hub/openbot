### Fixed

- Claude now compacts a chat at the size in Settings > Claude > "Compact chats at". Before, a
  `CLAUDE_CODE_AUTO_COMPACT_WINDOW` variable in Settings > Claude > Environment, or in the `env` of a
  Claude settings file, replaced that size, and the screen did not show it. A chat could then grow
  to 1M tokens before it compacted and use up a plan allowance quickly. To let such a variable set
  the size, choose "Claude Code default". Update the server too, when your agents run on a joined
  server.
