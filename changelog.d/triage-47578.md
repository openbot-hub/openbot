### Fixed

- An MCP app such as Notion stays signed in when its sign-in service has a short problem. Before, OpenBot told all agents that the sign-in had ended and asked you to sign in again, although the sign-in was still saved.
- OpenBot now writes to its provider log why it could not renew the sign-in of an MCP app. Before, no log file had the reason.
