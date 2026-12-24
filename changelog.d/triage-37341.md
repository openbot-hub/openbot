### Fixed

- A Pi agent, or an agent on a service that you connect with only an API key, such as OpenRouter, now
  continues its work when the model refuses the chat as too large in the middle of a task. OpenBot
  starts a new session with the chat history and the completed steps, and the agent continues from
  there one time. Before, the task stopped with "This chat became too large to send to the model" and
  you had to send a new message. On a joined server, the server must also have this version.
