### Fixed

- A Gemini agent in a long chat now finishes a command that runs in the background, such as a build or a test, and
  tells you the result. Before, when the chat reached its "Compact chats at" size, OpenBot compacted it while the
  command still ran. The command stopped, and the agent never reported back. OpenBot now compacts the chat after the
  report. On a joined server, that server must also be on the new version.
