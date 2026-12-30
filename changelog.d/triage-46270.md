### Fixed

- When Claude works through a gateway and the gateway's budget is used up, an agent with automatic backup
  models now continues on its backup and shows **Usage limit reached**. Before, each message failed until
  you changed the model. Another "too many requests" (429) answer of the gateway also moves the agent now.
