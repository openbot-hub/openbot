### Fixed

- Workflow chat now shows why a message failed. Before, it showed nothing.
- When you are signed out of the first account of a provider, Workflow chat now continues on another connected plan
  account of that provider. It leaves that account again when it is signed out or at its usage limit and another plan
  account is ready. It never starts to use an API key by itself, and Gemini accounts do not change by themselves. If
  your Claude sign-in expired and only your API key is connected, Workflow chat tells you how to use the key. For a
  joined server, the server must also be on this version.
