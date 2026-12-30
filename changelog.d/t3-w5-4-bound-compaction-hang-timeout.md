### Fixed

- A stalled context compaction no longer blocks an agent's queued messages for up to 20 minutes. OpenBot now stops a stalled compaction after 5 minutes (2 minutes when the provider retries), and immediately cancels a running compaction when you switch the agent's provider, account, or model so queued messages continue on the new runtime.
