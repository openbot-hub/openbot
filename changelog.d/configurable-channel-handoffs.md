### Added

- Choose how many times agents can hand work to each other for one request in a channel, up to 64, in Channel settings > Handoffs per request. The default stays 8. On a joined server, the server must also be on the new version.
- When a channel task stops at this limit, Continue for longer raises the limit for the channel and continues the task.

### Changed

- A channel task that stops at the handoff limit now says how many handoffs it made. Before, it said that the members passed the task between them too many times, also when the lead only gave out parts of the work.
