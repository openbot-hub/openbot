### Fixed

- OpenBot no longer closes about two minutes after each start when a Codex or Claude chat has a very
  large turn. Before, it ran out of memory while it imported the chat history, and it started the
  same import again after each restart.
