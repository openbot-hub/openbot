### Fixed

- "Agent starts new chats" now works when a chat gets long. OpenBot tells the agent that its main chat is
  long, or that it was compacted. The agent then saves notes and starts a new chat when the current job is
  complete. Before, agents did not know that a chat was long, so it was only compacted again and again.
