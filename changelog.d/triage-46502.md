### Fixed

- End a Gemini agent's turn a few seconds after its request fails, also when you sent a message while
  the agent worked. Before, the turn could stay at work for 15 minutes and then show only "Gemini
  stopped responding". The message that the agent did not read now starts by itself.
