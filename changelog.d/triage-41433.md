### Fixed

- When a plan step of an agent waits for an outside event that starts one of its routines, such as a webhook, OpenBot
  now tells the agent to open a wait. The chat then stays quiet until the event comes. Before, the agent could
  continue many times and write the same status message again.
