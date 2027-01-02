### Security

- Block temporary tables, temporary virtual tables, `WITH` queries that use `replace(...)`, and
  SQL statements that contain NUL bytes in agent data tables, and redact saved secrets in agent data
  tool errors. Before, an agent could shadow another agent's table in the shared data process,
  bypass read-only or write SQL checks, or expose a secret in an error message.

### Fixed

- Detect an uncheckpointed database WAL on startup before restoring older backup data, and check
  schema version and database integrity before running migrations after an unclean shutdown. Before,
  restarting after a crash could overwrite recent workspace data with an older copy or migrate a
  damaged database before reporting it.
- Keep chat message order, history replay, search backfill, and provider session switches reliable.
  Before, switching back to an earlier provider session could keep the old session active, replaying
  a chat that started with a streamed message or repeated attachment IDs could fail, search backfill
  could index partial streaming text or skip a retry after rollback, and updating a message to a
  question prompt could show messages in the wrong order.
- Keep still-referenced attachments and chat history intact when deleting an agent, deleting a
  channel, clearing chat history, editing a queued message, interrupting image generation, or
  running retention cleanup. Before, those operations could remove attachment files that another
  chat, channel, or workflow step still used, or leave orphaned generated files behind.
