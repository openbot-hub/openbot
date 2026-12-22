### Fixed

- A Transfer import, an agent copy or a large attachment to a joined server now continues where it
  stopped when the connection is lost and comes back. Before, the server deleted the part that it was
  getting, up to 8 MB, and the desktop app sent it again from the start. On an unstable connection, an
  import could run for hours with a progress bar that did not move and no error. The server also no
  longer leaves an empty folder for each connection. Update the server to get this fix.
