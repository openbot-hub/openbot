### Changed

- Gemini uses much less memory on macOS and Linux when many agents work at the same time. The chats now share one Gemini
  process. Before, each open chat had its own process of about 100 MB. A chat with a slow MCP server still gets its own
  process, so it does not slow the other chats. To give each chat its own process again, add the variable
  `OPENBOT_GEMINI_SHARED_PROCESS` with the value `0` in Settings → Providers → Gemini → Environment. On a joined
  server, the server must also be on the new version.
- OpenBot now installs Gemini CLI 1.6.5.
