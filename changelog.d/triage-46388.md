### Fixed

- Proactivity now checks a message with a deadline in time when the agent works for a long time, and sends an alert before
  the deadline. It also checks waiting messages as soon as the agent finishes. Before, it waited until the agent was
  free, so a deadline could pass with no alert. On a server, this needs the new version on the server.
