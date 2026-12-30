### Fixed

- A ChatGPT chat no longer sends the pictures of a stopped message again. When you stopped a message with pictures before
  the agent started to think, or when ChatGPT did not react to it, each later message sent all these pictures again, also
  a message with only text. The next answer could then take very long or not come. The message stays in the chat, and the
  agent still knows its text and opens the pictures when it needs them. On a joined server, the server must also be on
  the new version.
