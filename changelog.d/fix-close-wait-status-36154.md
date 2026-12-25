### Fixed

- When `openbot.close_wait` cannot find a wait, the failure now says which agent owns a wait with
  that id, and it carries the agent's current open waits, the same list that `openbot.list_waits`
  shows. Before, `close_wait` said the wait was not open while `list_waits` still listed it, and
  the agent could not tell which part was stale.
