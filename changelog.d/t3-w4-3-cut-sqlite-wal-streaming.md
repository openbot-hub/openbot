### Changed

- Reduced disk write activity while agents stream replies by coalescing SQLite WAL checkpoints, updating in-progress reply events in place, avoiding extra database flushes on live snapshot updates, waiting until a reply completes before indexing it for search, and batching main and provider diagnostic logs.
