### Fixed

- Gemini chats no longer wait 10 seconds before each message when an MCP server never answers. After a
  slow start, OpenBot tests the servers in the background, opens the chats without the server that does
  not answer, and shows its name. The server comes back to the chats after it answers again. Before,
  each message waited and nothing told you which server was the cause.
