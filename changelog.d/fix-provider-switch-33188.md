### Fixed

- If a scheduled routine in its own thread times out while starting, it now runs on the new provider
  when a provider change is waiting. On a joined server, you can also change providers at once when
  the only queued work is from routines that inherit the agent's model and provider and wait for
  that provider to start. The joined server must also be on the new version.
