### Fixed

- Show a failed message when a Claude Code hook blocks it. OpenBot used to mark the message
  as complete and skip the agent's instructions. The next message now includes the instructions
  and other context that Claude did not receive.
