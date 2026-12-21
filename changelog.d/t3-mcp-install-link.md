### Added

- Add a remote (HTTP) MCP server from an install link that another app gives you:
  `https://openbot.run/mcp/install?name=<name>&config=<base64 JSON>` or
  `openbot://mcp/install?…`, in the same format as the install links of Cursor and Smithery. OpenBot
  opens Marketplace › Apps › custom MCP with the name and address filled in, and a note that the
  values came from a link. When you can add MCP servers on more than one server, you first choose the
  server. OpenBot saves nothing until you select Save, and then signs in as the form does. A link that
  asks to run a command, uses SSE, or contains keys or headers is refused with the reason. The page
  on openbot.run also opens the web app, and shows the manual steps when OpenBot is not installed.
