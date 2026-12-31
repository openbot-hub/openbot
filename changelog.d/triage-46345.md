### Fixed

- When a model refuses a chat because a tool call in its saved history is not complete (seen with GitHub Copilot:
  "Missing namespace for function_call"), the agent now continues your message or routine one time in a new session,
  with the steps that it already did. Before, the routine run failed, and each later message in the chat failed with the
  same technical error. On a joined server, the server must also be
  on the new version.
