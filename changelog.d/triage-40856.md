### Fixed

- Agents can stay silent when an event wakes a chat that waits for something else. Before, OpenBot asked the agent
  for a message each time. The wait stays open, and the agent still writes the result when it closes the wait.
- An agent that closes a wait and then reaches a usage limit gives the result when it continues. Before, the result
  could be missing from the chat.
