### Fixed

- Keep an agent's own API key when you ask the agent to remove a key and the Vault has another key
  with the same name for all agents. Before, the agent saw only its own key and deleted it at once.
  Now it sees both keys and must say which one it means. On a server, this needs the new version on
  the server.
