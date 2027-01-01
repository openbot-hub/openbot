### Fixed

- The context meter of a custom agent that runs the `opencode` command said "This agent does not compact its context.",
  although OpenCode compacts the chat by itself. Now the meter says "The provider manages automatic compaction.", and
  it does not turn red when the context is almost full. A chat from before the update shows the new text after its next
  reply. For an agent on a joined server, the server must also be on the new version.
