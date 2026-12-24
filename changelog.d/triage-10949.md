### Fixed

- Gemini chats no longer wait 10 seconds before each message when an MCP server never answers. OpenBot
  tests the servers in the background after a slow start, opens the chat again without the server that
  does not answer, and shows its name. Before, each message waited and nothing told you which server
  was the cause.
