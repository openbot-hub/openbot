### Fixed

- Stop filling the chat with short messages such as "Now I will check part 2 of the file." when an OpenCode,
  Gemini, Grok or custom ACP agent ends each turn with its next step and OpenBot continues the request.
  These lines now go into the steps of the reply, and the chat shows the real answer. Turn on "Show notes
  from ACP agents" in Settings to see them as messages. On a joined server, the server must also be on the
  new version.
