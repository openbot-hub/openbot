# Account API and Durable Objects guidance

- When adding mobile account routes, update `dev-network-access.ts` and `test/dev-network-access.test.ts` with allowed and adjacent denied paths.
- D1 migrations apply before Worker deploy; keep migrations backward-compatible with the live Worker (or expand, deploy, then contract).
- Profile writes await only the durable outbox insert; send Signal webhooks via `waitUntil` with a timeout.
- Durable Objects: minimize SQLite row writes (0 on connect/reconnect/ping, `last_seen` <= 1/24h) and add write-budget E2E via `apps/auth-api/scripts/measured-account-live.ts`.
- Run DO SQL synchronously before any `await` and re-read state after `await`. Use bounded exponential backoff with jitter on retries. Give inter-DO messages idempotency keys or monotonic versions; send critical state via Queues or outbox + Alarm.
- Use Hibernation WebSocket APIs (`acceptWebSocket`, `setWebSocketAutoResponse`), keep `serializeAttachment` < 1 KB, separate socket code from business logic, and respect DO limits (<= 6 concurrent fetches, <= 100 SQL bind params, Alarm pruning, lazy additive schema in `blockConcurrencyWhile`).
- Never edit old DO migrations in `wrangler.jsonc` or revert the objects-Worker split; roll back the main Worker with `wrangler rollback` after setting the deploy hold so pushes to `main` do not redeploy bad code.
- Deploys use `--keep-vars`; retire a var by setting it to `""` or deleting it in Cloudflare.
- Keep D1 overload responses at 500 + `Retry-After` (`withOverloadRetryAfter`), never 503 (503 clears desktop GitHub token cache).
- Use SQL `RETURNING` (not `meta.changes`, which includes triggers), delete large D1 sets in paused 1,000-row batches, put host/scheme redirects in Cloudflare zone rules, keep test D1 read replication `auto`, and run only indexed aggregate prod queries.
