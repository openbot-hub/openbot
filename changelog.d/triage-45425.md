### Fixed

- A chat message or a teammate's message to an OpenCode agent no longer fails at once when OpenCode
  cannot open the chat for a short time. The message waits, and OpenBot tries again after 15, 30 and
  60 seconds. If OpenCode still does not open the chat, a plain message tells you what to do.
