### Fixed

- A Claude agent now follows the current `AGENTS.md` after its chat is compacted, also when the file changed while the agent
  was working. Before, the agent got the old text again until your next message. On a server, this needs the new version on
  the server.
