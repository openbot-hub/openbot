### Fixed

- MCP servers: when you change the scopes of a sign-in app, OpenBot now asks you to sign in again, and
  Sign in opens the sign-in page with the new scopes. Before, Sign in opened no page and kept the old
  access, so tools that need the new scopes failed. Until you sign in, tools keep the old access. If you
  changed the scopes before this update, select Sign out, then Sign in. On a joined server, the server
  must also be on the new version.
