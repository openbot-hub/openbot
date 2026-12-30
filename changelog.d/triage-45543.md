### Fixed

- An OpenCode agent now stays on a model that your own provider lists through `discovery` when that list is slow or
  does not load. Before, the message failed and the agent moved to another model. The first start with a new provider
  still needs the list. On a joined server, the server must also be on the new version.
