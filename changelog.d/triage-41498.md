### Fixed

- When a routine asks a channel, the result now comes back to the thread of the routine, and the agent reports it
  where the routine reports. Before, OpenBot archived the thread while the channel still worked, and the result
  went to the main chat of the agent, also for a routine that runs in its own thread. For a joined server, the
  server must be on this version.
