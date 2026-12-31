### Fixed

- When a shared computer refuses to start an allowed command or to open a file, the agent now learns that the approval is
  not the cause and that no request is waiting. Before, the message said only "No permission", so it looked as if an
  approval request was missing.
