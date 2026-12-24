### Fixed

- The report of a routine is no longer lost when the OpenBot database is busy just as the run ends. Before,
  the run showed as succeeded and the report never came to the chat. OpenBot now tries again until the report
  is in the chat, also after a restart. For agents on a server, the server must also be on this version.
