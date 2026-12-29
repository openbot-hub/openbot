### Fixed

- A Claude agent that had background work running could call "nothing to report" hundreds of times
  in one turn after a teammate's message or a routine run, and use up subscription usage for many
  minutes. Now OpenBot tells the agent that the turn already ended, and the background work keeps
  running. If the agent still repeats the call, OpenBot stops the turn after a few calls. This also
  stops its background subagents. On a joined server, the server must also be on the new version.
- An agent that asked for a new chat and then called "nothing to report" again and again in the same
  turn was never stopped. Now OpenBot stops that turn after the repeated call.
