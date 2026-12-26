### Fixed

- The token count of an OpenCode agent now includes the tokens that OpenCode uses to compact the chat. Before, "Tokens"
  in Trace and the totals in Usage left them out, but the cost included them. A compaction that you start yourself is
  now also counted. Earlier turns keep their old count. On a joined server, that server must also be on the new version.
