### Fixed

- When a model was missing from the model list of Codex, Claude or another provider for a short time,
  each agent that used it now goes back to it when it is in the list again. Before, these agents
  stayed on the replacement model until you changed each one by hand. An agent that OpenBot moved
  before this update does not go back by itself: select its model again. On a joined server, the
  server must also be on this version.
