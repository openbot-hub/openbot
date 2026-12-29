### Fixed

- Agents now read the full title and description of an agent. Before, normal words after a word such as
  `tokens:` and email addresses showed as `[redacted]`, and an agent that edited the description could save
  `[redacted]` in place of them. Saved secrets and known key formats stay hidden, and an agent can no longer
  save `[redacted]` over them. A joined server must also be on the new version.
