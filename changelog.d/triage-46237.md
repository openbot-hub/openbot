### Fixed

- A workflow model step or AI condition now says why it failed when the provider refuses to start it,
  for example when Codex does not accept its settings. When the provider's program stops at once, the
  step says that the model stopped. Before, it said only "The model could not answer. Run the step
  again." On a joined server, the server must also be on the new version.
- When Codex refuses its settings in a chat on Windows, the message no longer shows part of the folder
  path when a folder name has a space.
