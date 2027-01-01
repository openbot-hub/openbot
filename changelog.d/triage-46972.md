### Fixed

- When Google must verify a Gemini account, an agent that checks your usage now knows it and can tell you. Before, it
  knew only that OpenBot could not read the usage. The server must also be on the new version.
- OpenBot no longer says that Google must verify a Gemini account when the usage check failed for a different reason,
  for example a lost connection or a location that Gemini does not support. The server must also be on the new version.
