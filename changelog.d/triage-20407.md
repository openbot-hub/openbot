### Fixed

- An agent no longer forgets the skill suggestions that it already showed you. Before, a suggestion
  that you skipped could come back in a side thread, in a long chat, or after some newer
  suggestions. Now the agent checks its last 20 suggestions from all its chats before it makes a new one.
