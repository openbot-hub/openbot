### Added

- Local scripts can read the status of each agent: ready, working, queued, or waiting for a person. `GET /v1/agents` and
  `openbot-cli list --json` also show when the current turn started and how many messages wait. Before, a script could
  not see if an agent was busy.
