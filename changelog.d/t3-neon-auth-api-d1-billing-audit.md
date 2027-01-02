### Fixed

- Payment for a custom server offer now completes and unlocks the server again. Before, the payment
  webhook updated the old database after the host database split.
- Company user removal through SCIM continues to work after a server changes owner. Before, SCIM
  kept the former owner as the actor, so member removal failed.
- A former server owner can no longer finish a pending Slack or Discord setup after losing
  ownership. Before, an OAuth callback started before the transfer still connected the workspace or
  guild.
- Deleting a server releases its company sign-in domains so another server can use them again.
  Before, deleted servers kept their claimed company sign-in domains locked.
