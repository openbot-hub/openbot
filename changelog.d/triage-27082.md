### Fixed

- Agents no longer use a provider account that you left out of the account pool. Before, when the
  accounts in the pool got to their usage limit, an agent could run on the left-out account, such as
  the first Claude sign-in, as a backup model or because the agent was on that account before. A
  routine with its own model could use it too. Now these turns run on an account in the pool. When no
  account in the pool is ready, the agent uses the next backup or waits. The list of backups to add
  and the usage-limit card no longer offer a left-out account. An account that an agent chose by name
  with `update_profile` stays in use. On a joined server, the server must also be on the new version.
