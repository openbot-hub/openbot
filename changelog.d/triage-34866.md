### Fixed

- Open email conversations in a very large mailbox. Before, an agent's `email_read` and the Email
  page showed "The mail server did not answer in time" for every conversation, because the search
  for your replies in Sent took too long. In a very large Gmail mailbox, OpenBot now finds your
  replies with Gmail's conversation ID. On other mail servers, when that search takes too long, the
  conversation opens without your replies, and OpenBot tries the search again the next time you open
  it. Update the server too, when your mailbox is on a joined server.
