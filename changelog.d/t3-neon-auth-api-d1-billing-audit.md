### Fixed

- A custom server offer can be paid again, and the server unlocks after the payment. Before,
  checkout for a new offer showed an error and the server stayed locked after payment.
- Company user removal through SCIM keeps working after a server changes owner. Before, removing a
  user through SCIM failed after a server transfer.
- A former server owner can no longer finish a pending Slack or Discord setup after losing
  ownership. Before, a setup started before the transfer could still connect Slack or Discord to
  the server.
- Deleting a server frees its company sign-in domains so another server can use them again. Before,
  a deleted server kept its company sign-in domains blocked.
- The server list of an invited new owner updates at once when the server is deleted. Before, the
  pending transfer stayed in the list until the next refresh.
