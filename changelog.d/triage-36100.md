### Fixed

- When Computer Use cannot connect to your signed-in Chrome or Edge because of the layout of its
  window, for example tabs at the side, the agent now asks you to turn on remote debugging in the
  browser, and then tries one more time. Before, the agent only got an error that pointed to the wrong
  window, and could not connect.
