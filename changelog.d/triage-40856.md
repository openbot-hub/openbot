### Fixed

- Agents can stay silent when an event wakes a chat that waits for something else. Before, OpenBot asked the agent
  for a message each time. The wait stays open, and the agent still writes the result when it closes the wait.
- Keep the answer of an agent's side thread after a restart, when an event woke the thread. Before, OpenBot could hide
  an answer that was already in the thread.
