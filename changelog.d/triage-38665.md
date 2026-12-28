### Fixed

- Agents get the exact text of code and configuration files that they read with the GitHub tools. Before, values such as `max_tokens` or a Kubernetes `secret` reference changed to `[redacted]`. Saved secrets and known key formats stay hidden, and the agent is told when a file is not exact. On a server, the server must also be on the new version.
