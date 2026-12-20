### Fixed

- When you ask an agent to start a workflow when an email arrives, it now uses the "New email" trigger
  with the correct mailbox. Before, agents did not know about this trigger, so they checked the inbox
  on a schedule, or made a trigger that never started. Update the server too, when your agent runs on
  a joined server.
