### Fixed

- When a plan step of an agent waits for an outside event that starts one of its routines, such as a webhook, OpenBot
  now tells the agent to open a wait. The chat then stays quiet until the event comes. Before, the agent could
  continue many times and write the same status message again.
- When an agent waits in a chat for one of its routines, the routine now runs in that chat and the agent answers once.
  Before, the routine's thread and the chat both worked on the request, so the agent could do the last step two times,
  such as publish a post twice.
