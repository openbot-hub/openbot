### Changed

- Switch between channels and agents faster in the desktop app. Channel switches now skip full
  channel and thread list refreshes when the channel is already loaded, agent switches reuse
  live-synced routines, queues, and waits instead of refetching on every visit, and unchanged skill
  reloads keep stable list references.
- Render long markdown conversations faster. Plain text message leaves now bypass full rich-token
  parsing and share per-message lookup maps, with no change to displayed messages.
