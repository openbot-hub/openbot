### Fixed

- When GitHub Copilot did not load OpenBot's tools for a message, for example because it could not get its
  MCP policy from GitHub, OpenBot now tells you. The answer stays, and the chat shows "GitHub Copilot ran this
  message without OpenBot's tools… Try again." A routine run is marked as failed with this reason, not as
  succeeded. The next message opens the session again with the tools.
