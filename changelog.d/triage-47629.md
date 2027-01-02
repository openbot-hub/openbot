### Fixed

- Agents with long instructions now get each change in an open chat. Before, when the instruction file was
  longer than 32,000 characters, a new rule at the end did not reach the chat, and nothing told you. Agents
  now get up to 128,000 characters of the file, and a list of the lines that you added or removed.
