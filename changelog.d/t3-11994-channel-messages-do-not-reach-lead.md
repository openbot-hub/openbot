### Fixed

- Answer a channel message that you send while an agent works there. Before, the message could get no
  answer and no error when the agent's turn ended before the agent read it, or when the agent's program
  stopped before the answer. Now OpenBot sends an unread message to the agent again. When the agent had
  already started on it, the channel shows a stopped task with Continue. On a joined server, the server
  must also be on the new version.
