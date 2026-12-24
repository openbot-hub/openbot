### Fixed

- Sign in to an MCP server that publishes its sign-in addresses only on its own address, such as
  Hevy (`https://mcp.hevy.com/mcp`). OpenBot now says that the server needs a sign-in app, and a saved
  sign-in app opens the correct sign-in page. Before, the sign-in said "The server answered 404. Check
  the URL.", and a saved sign-in app opened a page that does not exist. On a joined server, update
  OpenBot on that server to get this fix.
