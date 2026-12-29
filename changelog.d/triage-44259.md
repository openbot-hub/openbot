### Fixed

- When an app refuses the key that you saved for it, the agent now says so and tells you where to enter a new key.
  Before, the agent's test said that the app was ready, because some apps list their tools without a valid key, and
  the agent asked you to send the request again. It works for ChatGPT agents, and for Claude agents when the key is
  in the Authorization header. On a joined server, the server must also be on the new version.
