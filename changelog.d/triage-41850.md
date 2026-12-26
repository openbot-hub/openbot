### Fixed

- A Kimi agent shows each reply once again. With Kimi Code 2.11.0, each reply showed two times after the agent
  started a command in the background.
- Stop ends a reply that a Kimi agent with Kimi Code 2.11.0 starts by itself after a background command. Before, the
  agent went on, and the next message failed. Stop also ends the other background commands of that agent.
