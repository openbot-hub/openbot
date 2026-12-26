### Fixed

- Usage shows the correct input tokens of custom agents that count cached input apart, such as MiniMax Code, omp and
  OpenCode. Before, a reply that used the cache showed too few input tokens, or its input was missing. Usage that is
  already saved does not change. On a joined server, the server must be on the new version.
