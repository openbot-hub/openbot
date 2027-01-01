### Changed

- Reduce token usage during resumed and idle chats by keeping 1-hour Claude and Pi prompt caches
  warm longer and reusing session framing across resumes.
- Keep tool lists and agent context ordering stable so provider prompt caches stay valid across
  turns and git worktrees.
