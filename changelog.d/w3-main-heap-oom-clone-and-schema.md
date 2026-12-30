### Fixed

- Stop the app from running out of memory or stalling during long conversations and slow remote
  connections. Before, streaming messages and rich thread cards were deep-cloned repeatedly, active
  turns and conditional-read caches could grow past their memory limits, stalled WebSocket clients
  could buffer large volumes of events, background ACP replays could retain unbounded history, and
  schema decoders were rebuilt on each call.
