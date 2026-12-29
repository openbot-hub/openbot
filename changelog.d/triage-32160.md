### Fixed

- Joined servers: when your computer is shared with agents and its connection to the server drops for a short time, an agent's action on your computer now waits up to 10 seconds for the connection to come back and then runs. Before, the agent could still see your computer but each action failed at once, even though sharing was on. The server must be on the new version.
