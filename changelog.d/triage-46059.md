### Fixed

- When Cursor ends a command and gives no result, OpenBot now marks the step as failed. This occurs, for example, when a
  Cursor hook asks for an approval that Cursor cannot show. **Show error** on the step says that the command may not have
  run. Before, the step looked like a command that ran. A command that you declined yourself looks the same as before.
