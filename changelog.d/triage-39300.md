### Fixed

- Messages reach an agent again when OpenBot shows "no such index" and does not send them. This happened when a part
  of the OpenBot database was missing. OpenBot now repairs it at the start, and the agent gets the messages that
  were already saved.
