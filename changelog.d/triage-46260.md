### Fixed

- After Claude's safety check refuses a message, your next messages now also work when the agent
  already used tools for that message. Before, Claude got the refused message again each time, so the
  channel or chat stayed blocked until you started a new conversation. The refused message stays on
  screen. The agent forgets its steps for it and checks what is done before it repeats work. On a
  server, this needs the new version on the server.
- When Claude's safety check refuses a turn that background work started, OpenBot now tells you what
  to do next in the agent's chat, not a technical error.
