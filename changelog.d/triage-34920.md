### Fixed

- Let a Muse agent use an app (MCP server) when only some of its tools have an input format that refers
  back to itself, such as Higgsfield. Muse 1.5.1 and newer leave out only those tools and tell the
  agent which ones. Before, OpenBot held back the whole app from Muse agents, so they got none of its
  tools. Older Muse versions still do not get such an app. Update the server too, when your agent
  runs on a joined server.
