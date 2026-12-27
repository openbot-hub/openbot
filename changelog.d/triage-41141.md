### Fixed

- A Claude usage limit no longer stops agents that use another model. Before, when an agent moved from Claude
  to another model, for example GPT-6.3-Astra, while a Claude helper still worked in the background, a late
  Claude limit was put on the new model. The usage card showed "0% GPT-6.3-Astra left" with Claude's reset
  time, and all agents on that model waited. A late Claude answer also no longer ends the usage limit of the
  new model too early. On a joined server, the server must be on this version.
- When an agent moves to a backup model at a usage limit, the note in the chat now names the model that
  reached its limit, for example "Claude · Claude Sonnet 5.6 reached its usage limit. Switched to ChatGPT ·
  GPT-6.3-Astra."
