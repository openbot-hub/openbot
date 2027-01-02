### Security

- Redact quoted Basic and ApiKey authorization headers, MCP URL passwords and secret query parameters, and MCP OAuth sign-in tokens on log, send, and publish paths, and redact saved browser proxy passwords in sent and published text only while keeping ordinary words readable.
- Mask MCP server URL credentials, query secrets, and command-line secrets for team members who can use a server without managing it, keep multi-account fragments intact, and block reading sign-in app settings for servers a member cannot see.
- Redact secrets in outbound workflow GitHub comments, issues, and labels, in external image and video prompts and errors, in instance transfer exports, and in shared app titles and agent template routine and skill names.
- Block untrusted top-level redirects in desktop app and browser windows while allowing embedded app frames to follow their own redirects.

### Fixed

- Keep detached Game Studio windows pinned to their joined server. Before, opening a detached Game Studio window on a joined server could switch requests back to the local server.
- Keep live voice account selection and per-account model pool flags when reading provider account settings in the desktop app. Before, those fields were dropped before reaching the window.
- Let a person who just joined a server connect without an error. Before, the server answered the first profile request with an error until its member list was up to date.
