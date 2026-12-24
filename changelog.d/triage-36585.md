### Fixed

- A Mistral chat works again after the agent looks at too many large pictures at once. Before, each new
  message failed with "stored JSON document is at capacity", also after a restart, until you started a
  new chat. Now OpenBot continues in a new session that has the chat history. A server must also be on
  this version.
