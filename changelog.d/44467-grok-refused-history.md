### Fixed

- A Grok agent no longer stays stuck after Grok refuses its chat, for example with "Invalid tool call function name" or
  "Invalid content part type". The agent now continues one time by itself in a new Grok session that has the chat
  history. If Grok refuses again, a plain text tells you what to do, and your next message gets an answer. On a joined
  server, the server must also be on the new version.
