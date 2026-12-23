### Added

- A client can now send a reaction with `notify: "background"`. The reaction stays on the message
  and starts no turn; the agent sees it as context at its next turn. Clients that do not send the
  field keep the current behaviour.
