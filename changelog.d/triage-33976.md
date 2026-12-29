### Fixed

- Agents now see that Claude needs a sign-in before they change a model. Before, when the sign-in ended while Claude was
  stopped because nobody used it, the model list still said that Claude was connected, and the change could be saved
  although Claude could not run. When you sign in again, the list also shows it at once. On a joined server, the server
  must be on the new version.
