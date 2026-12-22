### Fixed

- ChatGPT agents get the tools of an MCP server again after a successful **Test connection**, also when
  the server gave an empty or old tool list at the start of the chat. Before, the test said that the
  server was ready, but the chat could stay without the tools. On a joined server, the server must also
  be on the new version.
