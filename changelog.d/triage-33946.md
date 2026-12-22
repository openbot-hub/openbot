### Fixed

- When an agent asks another agent to stop, OpenBot now cancels the caller's queued requests even if the other agent is still starting a turn. Previously, those requests could run later. **If you use a joined server, update the server too.**
