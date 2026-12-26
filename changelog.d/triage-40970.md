### Fixed

- Let a Mistral agent finish the subagents and background commands that still run after its reply, and post their
  result in the chat. Before, OpenBot showed the agent as idle, stopped this work after some minutes, and the next
  message started it again.
- Turn off the timers and goals of Mistral Vibe for Mistral agents, because they started work that the chat did not
  show. Use OpenBot routines for timers.
