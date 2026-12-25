### Fixed

- Let an agent on a Cloudflare Workers AI model of a custom provider finish a task that uses a tool.
  Before, the turn failed with "Bad input: Error: oneOf at '/' not met". This needs OpenCode 2.5.0 or
  later. On a joined server, the server must also be on the new version.
- Say that a custom provider needs an API key when it refuses a request with a payment error on
  OpenCode 2.6.7. Before, the chat showed only the provider's own text.
