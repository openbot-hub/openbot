### Fixed

- A Claude agent is no longer told that its instruction file is gone when its `CLAUDE.md` file is still
  there. Before, this could happen when OpenBot opened the chat again or after a turn that failed, and the
  agent could stop following its instructions.
