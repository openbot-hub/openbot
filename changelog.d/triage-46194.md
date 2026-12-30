### Fixed

- Continue a chat with many images when the model service says that the request is over its size
  limit. OpenBot now starts a new session with the chat history and sends the message again. Before,
  each new message in the chat failed with "Request body exceeds the maximum size", until you started
  a new chat. On a server, this needs the new version on the server.
