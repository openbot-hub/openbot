### Fixed

- When you share your computer with a server and write to an agent while it reads a report from another
  agent, your message now waits and gets its own turn. The agent can then use your computer. Before, your
  message joined the turn of the report, and the agent told you to send it again. The queue shows why the
  message waits. The server must also be on the new version.
