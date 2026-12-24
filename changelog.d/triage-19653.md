### Fixed

- Continue an OpenCode reply when the reasoning effort of its model is gone. With an Ollama or LM
  Studio model, a chat, a routine or a run on a backup model could stop with "This model is not
  available to you" and "Variant unavailable", also after a tool had finished. The agent now finishes
  the reply without the effort. On a joined server, the server must also be on the new version.
