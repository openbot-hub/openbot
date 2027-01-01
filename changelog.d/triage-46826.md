### Fixed

- When you choose the agents of an API key in Server settings > Vault, each of these agents now gets its
  key file immediately. Before, an agent got the file only after it listed its keys, so its scripts could
  not read the key. On a server, this needs the server to be on this version.
