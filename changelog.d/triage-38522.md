### Fixed

- A message that you send at the moment when a Claude agent finishes now gets its answer. Before, when
  the next message came before Claude wrote its first words and the agent's settings had changed,
  OpenBot started Claude again. Your message then showed as delivered, but got no answer. On a joined
  server, the server must also be on the new version.
