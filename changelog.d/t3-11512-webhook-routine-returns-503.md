### Fixed

- Webhook routines work again after you remove a server from your account and publish it again on its
  computer. Before, the server was online, but each webhook request got 503 until OpenBot restarted.
  The routine gets a new endpoint, so copy it into the sender.
- When a server with only webhook routines is removed from the account, its routines now say so and
  show "Connect again". Before, they said only that the host was offline.
