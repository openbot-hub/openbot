### Fixed

- When a channel has 32 memories, its agents now make room: they forget a memory that an agent saved
  and that is no longer true, or combine two related memories, and then save the new fact. They tell
  you which memories they forgot. They do not forget memories that people saved. When people saved
  all 32, the agent tells you that the fact was not saved. Update the server too, when your agents
  run on a joined server.
