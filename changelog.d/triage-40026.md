### Fixed

- A Mistral agent at "Ask first" now uses OpenBot's own tools, such as memory, the browser and messages to other agents,
  without an approval card for each call, the same as Gemini and Claude agents. Shell commands, file changes and tools of
  other MCP servers still ask, and OpenBot still asks before actions such as publishing a site. On a joined server, the
  server must also be on the new version.
