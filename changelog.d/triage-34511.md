### Fixed

- A Pi agent no longer stays "working" with no end when Pi compacts the chat after a reply and the
  model does not finish the compaction. After 20 minutes, OpenBot stops the compaction, keeps the
  reply and continues with the next messages. The chat shows "Could not compact context". When the
  chat is almost full, OpenBot then compacts it itself before the next message, and the chat shows
  the result of that compaction. Before, the agent and all the messages after it waited until
  somebody stopped Pi by hand.
  **If you use a joined server, update the server too.**
