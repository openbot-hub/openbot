### Fixed

- A message that joined an agent's running work stays with that work when OpenBot starts it again by itself, for example after Gemini refuses a request or when a backup model continues. Before, the message went back to the queue, and the agent did the work again before it read the message. On a joined server, the server must also be on the new version.
