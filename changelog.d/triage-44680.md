### Fixed

- A Claude reply that stops while the connection stays open now shows "No answer yet" after 2 minutes
  and ends after 15 minutes. Before, the reply could stay open for hours with no message, and later
  routine runs waited behind it.
