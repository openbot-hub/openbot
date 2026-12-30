### Fixed

- Stop long streaming agent replies from freezing the desktop app while secret redaction runs. OpenBot
  now masks streamed replies incrementally, caches MCP secret masks across deltas, and avoids
  unnecessary regex scans on ordinary text while keeping all secret redaction rules active.
