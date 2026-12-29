### Fixed

- Add MCP servers that accept only the newest MCP version, such as Shop (`https://mcp.shop.com`). Before,
  OpenBot said "Unsupported protocol version" and an agent could not save the server, although its tools
  worked. **Test connection**, **Sign in** and the tool calls that OpenBot makes for an agent now also work
  with these servers. On a joined server, the server must also be on the new version.
