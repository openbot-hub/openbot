### Fixed

- When an agent on Pi, OpenRouter, DeepSeek or Inception searches for the tools of a connected MCP server by its name,
  it now gets up to 8 tools of that server together, the best matches first. Before, it could get only one tool and
  spend minutes on more searches. On a joined server, the server must also be on the new version.
