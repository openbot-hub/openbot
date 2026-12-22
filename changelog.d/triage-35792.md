### Fixed

- When a provider CLI that OpenBot downloaded is damaged and does not start, OpenBot downloads it
  again. Before, OpenBot could use an older installed CLI with no message, and the model list did not
  show newer models. **Download** now also replaces a copy that does not start. For agents on a
  server, the server must also be on this version.
