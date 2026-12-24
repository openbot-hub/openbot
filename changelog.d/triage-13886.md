### Fixed

- Agents now know that a routine run cannot create routines or later reminders. When you ask for a
  routine that needs them, the agent creates them in the chat or tells you about the limit. When an
  older routine asks for such a change, the run does the rest of its task and tells you to ask the
  agent for the change in a chat. Before, the run stopped with no next step.
