### Fixed

- A Mistral agent no longer stays stuck after the model refuses a message, for example because a photo is too large for
  the model. The agent now tries one time by itself in a new Mistral session that has the chat history. If the model
  refuses again, a plain text gives the reason, and your next message gets an answer. On a joined server, the server must
  also be on the new version.
