### Fixed

- When Claude refuses the sign-in, the `CLAUDE_CODE_OAUTH_TOKEN` or the API key of your own Claude
  account, the provider settings now show the problem and what to fix. Before, the account stayed
  "Connected". Your agents still try each message, and the account shows as connected again after a
  reply works or after you fix the problem there. On a joined server, the server must also be on the new
  version.
