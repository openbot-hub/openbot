### Fixed

- After a passed MCP server test, a ChatGPT (Codex) chat whose last call to that server failed now gets
  a new connection with the next message. Before, the test said that the server was ready, but the chat
  kept a lost connection and each call failed. A joined server must be on the new version.
