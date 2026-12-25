### Fixed

- OpenBot no longer shows the error "ACP background replay failed: ProviderClientOperationError" when it cannot
  read the background work of an OpenCode or Kimi Code agent one time. It tries again after 2 seconds. When it
  cannot read the work for a minute, the agent's chat shows one plain message that tells you to ask the agent for
  the result. On a joined server, the server must also be on the new version.
