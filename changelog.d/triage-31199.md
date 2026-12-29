### Fixed

- A workflow step can now use the fields of its trigger after an agent or model step that has answer
  fields. Before, a later notification with `{{issue}}` failed and named the field as a problem. On a
  joined server, the server must also be on the new version.
