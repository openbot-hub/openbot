### Fixed

- When an agent makes a small mistake in the ID of a workflow, it now learns which workflow has almost the same ID and can
  try again. Before, it was told that the workflow no longer exists, although the workflow was still there. On a joined
  server, the server must be on the new version.
