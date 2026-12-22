### Fixed

- When an agent deletes its own API key and the Vault has another key with the same name, the agent
  now learns that the Vault key remains and that you can delete it in Server settings > Vault.
  Before, the agent got only "removed", so it could tell you that no key was left. For agents on a
  server, update the server too.
