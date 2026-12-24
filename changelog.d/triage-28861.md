### Fixed

- OpenBot tools, such as sending a message to another agent or starting a task, now work when two or
  more OpenCode chats of the same agent work at the same time, also in routines and subagents. Before,
  the calls failed with "The openbot call did not name its session". With OpenCode 1.x, each busy chat
  now uses more memory (about 275 MB) and takes a few seconds longer to open, also when it opens again
  after a pause. On a joined server, the server must also be on the new version.
