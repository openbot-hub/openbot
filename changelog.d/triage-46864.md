### Fixed

- A workflow with a "New email" trigger no longer skips an email that the mail server returns late. Before, OpenBot could
  pass such an email and never start the workflow for it.
