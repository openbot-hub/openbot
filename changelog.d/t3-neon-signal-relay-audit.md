### Security

- Revoking a team member or ending a remote session now disconnects active sessions and stops reconnects even after a session renewal. Before, a renewed session could stay connected or reconnect after its membership was revoked.
- Unlinking a Slack workspace, Telegram chat, Discord server, or webhook now immediately stops pending deliveries, Discord calls, Telegram callback answers, and Telegram file transfers for that connection. Before, queued events, calls, or file links could still run briefly after unlinking.
- Public OpenBot MCP addresses now refuse browser requests with an `Origin` header on every HTTP method, and Signal no longer saves public MCP address IDs in its restart snapshot file. Before, non-`POST` or invalid-path requests with an `Origin` header did not return `403`, and address IDs were written to the snapshot file.
