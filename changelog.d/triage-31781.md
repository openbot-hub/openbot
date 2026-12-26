### Fixed

- In a WhatsApp group that answers only mentions, a new mention now joins the sender's newest waiting
  request in the group when the queue is full for that person or for the agent. Before, OpenBot
  refused it with a red cross and "Too many requests are waiting. Try again later.", and the agent
  never got it, also while the agent worked normally. The answer comes in the thread of the waiting
  request. When the sender has no waiting request, OpenBot still refuses the mention. Update the
  server too, when your agent runs on a joined server.
