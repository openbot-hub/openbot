### Fixed

- A Claude reply that stops now ends after 15 minutes with no progress, also when Claude still signals
  that the connection is open. Before, the reply could stay open for hours, with no message in the
  chat, and later routine runs waited behind it.
