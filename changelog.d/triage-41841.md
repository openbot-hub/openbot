### Fixed

- OpenCode agents with Computer Use on now answer without a new OpenCode start when you switch between
  them. Before, two agents that you used in turn started OpenCode again at each message. OpenBot now
  keeps the last 3 of these chats ready for 5 minutes, and fewer when a server has little free memory.
  A server must also be on this version.
