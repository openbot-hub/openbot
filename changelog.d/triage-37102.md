### Fixed

- Agents stop asking an MCP server that wants a sign-in until you sign in to it. Before, each new chat
  asked again. Some servers, such as Home Assistant, counted each request as a failed login and could
  block the computer. On a joined server, the server must also be on the new version.
