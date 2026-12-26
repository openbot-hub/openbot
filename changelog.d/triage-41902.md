### Fixed

- A question that a routine asks now stays open after the run when the agent cannot wait for the answer, as with Devin,
  Kiro, Hermes and Gemini agents. Before, the card closed after about two minutes, and the agent could show the same question
  again and again. Answer the card when you come back, and the agent continues in the routine's thread. The card closes
  when the routine runs again. On a joined server, the server must also be on this version.
