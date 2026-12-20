### Fixed

- Start a DeepSeek Harness (`dsh`) agent when one of its apps is offline, for example a linked
  computer that is turned off. Before, the harness refused the whole session with "initial connection
  or tool synchronization failed", so a scheduled routine did not run. Now OpenBot leaves that app out
  of the session, shows that it did not start, and the run starts with the other apps. Update the
  server too, when your agent runs on a joined server.
