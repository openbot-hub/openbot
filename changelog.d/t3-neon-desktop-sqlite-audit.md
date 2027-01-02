### Security

- Block temporary tables, temporary virtual tables, `WITH` tables named `replace`, and SQL
  statements that contain NUL bytes in agent data tables, and redact saved secrets in agent data
  tool errors. Before, an agent could shadow another agent's table in the shared data process,
  bypass read-only or write SQL checks, or expose a secret in an error message.

### Fixed

- Show the newer-version error instead of a damaged-database error when OpenBot opens a database
  from a newer release after an unclean shutdown.
- Refresh chat message order when an existing message updates to a question prompt. Before,
  updating a message on the same timestamp could show messages in the wrong order.
- Keep attachment files intact when clearing chat history fails or when retention cleanup runs while
  a workflow step finishes writing a file. Before, clearing chat history could delete attachment
  files even when history deletion failed, and retention cleanup could miss a file newly written by
  an updated workflow step.
