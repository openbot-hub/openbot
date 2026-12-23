### Fixed

- When Codex stops answering and OpenBot ends it, the local MCP apps that Codex started now end too on
  macOS and Linux. Before, an app such as Lark could keep running for days and use memory. Servers and
  other commands that an agent started keep running.
