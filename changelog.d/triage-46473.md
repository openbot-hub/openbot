### Fixed

- When you delete a side thread, OpenBot now also deletes the copy of that chat that the provider keeps
  on the computer, as "Delete history" and "Delete agent" already do. Codex archives its copy, and a
  provider that cannot delete its copy keeps it. Automatic cleanup of old side threads does not change.
  On a server, this needs the new version on the server.
