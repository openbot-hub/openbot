### Fixed

- When an agent waits for you at a browser sign-in or password card, it now reads a message that you send into
  its work. Before, it read the message only after you finished or closed the card. The card stays open, and the agent gets
  the result when you finish. A message that waits in the queue still waits, until you select **Steer**.
- When Codex or Gemini stops unexpectedly before the agent answers a message that you sent during its work, OpenBot now
  sends the message again. Before, the message failed. On a joined server, the server must also be on the new version.
