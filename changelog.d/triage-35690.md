### Fixed

- An OpenCode agent with a custom provider model now stays on its model when OpenCode starts slowly.
  OpenBot waits up to 30 seconds while OpenCode loads its models. Before, the agent moved to its
  backup model, or the message failed with "OpenCode does not offer … now", although the model worked
  a few seconds later. When your agents run on a joined server, update the server too.
