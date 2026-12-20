### Fixed

- End a message that stays running after its turn ended. Before, the agent showed "Thinking" with no
  end, Stop did nothing, and Delete said "Stop the agent and cancel its queued messages before
  deleting it." until a restart. Now OpenBot ends such a message when the turn ends and before it
  deletes the agent. Update the server too, when your agent runs on a joined server.
