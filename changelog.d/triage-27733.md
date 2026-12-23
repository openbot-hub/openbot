### Fixed

- The context meter of a Hermes agent said "This agent does not compact its context.", although Hermes
  compacts the chat by itself. This also applied to a custom agent that runs the `hermes` or `omp`
  (Oh My Pi) command. Now the meter says "The provider manages automatic compaction.", and it does not
  turn red when the context is almost full. Other custom agents do not change. For an agent on a
  joined server, the server must also be on the new version.
