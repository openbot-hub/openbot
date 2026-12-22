### Added

- Usage now estimates the cost of Claude Opus 5.6 and Claude Sonnet 5.6 also when Claude Code does not
  give a cost, such as for the first reply after a restart, and for skills. The built-in Claude model
  list has both models.

### Changed

- Claude Opus 5.6 and Claude Sonnet 5.6 start on Medium effort, as Anthropic recommends. Before, they
  started on High. An agent that already has an effort keeps it.
- Small background tasks of an agent on Claude Opus 5.6 or Claude Sonnet 5.6 can now use Claude Haiku
  5.5, which costs less.
