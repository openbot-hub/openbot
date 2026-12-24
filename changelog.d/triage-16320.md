### Fixed

- Mistral agents: when OpenBot has to go back from a faulty Mistral Vibe version, your chats open in the
  version that comes with OpenBot. Before, OpenBot went back to Mistral Vibe 3.1.0, and each message in
  an existing chat could fail with "Invalid request parameters (effect.toolCallId: Extra inputs are not
  permitted)". OpenBot now comes with Mistral Vibe 3.2.9. On a joined server, the server must also be on
  this version.
