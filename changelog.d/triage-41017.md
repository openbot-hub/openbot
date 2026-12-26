### Fixed

- An agent that checks a file that it sent to a Telegram chat now learns that OpenBot sent the message and
  where to see the names of the files that Telegram accepted. Before, OpenBot told the agent that the
  message had no files, although the file was in the chat. When the agent works on a server, the server
  must also be on the new version.
