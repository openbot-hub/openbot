### Changed

- Avoid returning duplicate raw snapshots when browser `run_script` returns `snapshot()` directly,
  and elide zero-change diffs on value-returning scripts.
- Trim browser snapshot payloads by omitting unchanged titles and viewports on diffs, filtering
  low-level console info and debug diagnostics, and unifying unfocused element field caps.
- Apply matching output caps and mutation checks to Chrome extension browser scripts.
