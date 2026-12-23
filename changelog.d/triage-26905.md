### Fixed

- When the model provider of an OpenCode agent answers a request with HTTP 404, the agent now moves to
  its automatic backup model, as it does for other refused requests. Without a backup model, when the
  provider cannot find the model or the address, the chat now says so in plain words and tells you
  what to check. Before, the
  turn stopped with the raw text "Internal error: Provider request failed with HTTP 404" and the
  backup models did nothing. For an agent on a joined server, the server must also be on the new
  version.
