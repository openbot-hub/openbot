### Fixed

- When an app or a linked server sends a task or a message to a shared agent whose provider cannot start, it now gets
  the reason, such as "Connect ChatGPT to continue." Before, it got only "operation_failed", and a second try with the
  same request could not succeed. The server that runs the agent must also be on the new version.
