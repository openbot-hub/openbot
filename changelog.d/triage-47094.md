### Fixed

- Shopify lets only some apps sign in to its MCP server, and OpenBot is not one of them yet. Sign in
  now says this at once. Before, it opened a page that showed only `{"error":"unauthorized_client"}`.
  Your agent also tells you, and no longer shows a Sign in card that cannot work. The Shopify tools
  that need no sign-in still work. On a joined server, the server must be on the new version.
