### Fixed

- Agents now keep their full conversation when an update of OpenBot also brings a new version of Bun, the program that
  runs some of their apps. Before, each agent that does not use Claude continued from a shortened history. ChatGPT and
  Kimi agents still start from that history after such an update. On a joined server, the server must also be on this version.
