### Security

- Block all temporary tables and SQL statements with hidden zero characters in agent shared tables,
  and redact saved secrets in agent data tool errors. Before, an agent could hide another agent's
  shared table, bypass write checks, or show a secret in an error message.
- Block writes that use a `WITH` table named `replace` to pass the read-only check.

### Fixed

- Show the newer-version error instead of a damaged-database error when OpenBot opens a database
  from a newer release after an unclean shutdown.
- Check pending database log data before restoring kept workspace data, so a valid workspace
  database is not replaced with an older backup copy.
- Save generated pictures together with their chat message, and keep a finished picture in the
  Library if saving the chat message fails or the message was removed.
- Refresh chat message order when an existing message updates to a question prompt. Before,
  updating a message on the same timestamp could show messages in the wrong order.
- Keep attachment files intact when clearing chat history fails or when automatic data cleanup runs
  while a workflow step finishes writing a file. Before, clearing chat history could delete
  attachment files even when history deletion failed, and automatic data cleanup could miss a file
  newly written by an updated workflow step.
