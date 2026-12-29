### Fixed

- OpenBot now gets your agents, chats, routines and server identity back when their files disappear from its data
  folder. Before, it started empty with no message, and showed the setup again. OpenBot now keeps a second name for
  these files, which uses no more disk space, and restores a missing file at the next start. When OpenBot has nothing to
  restore but finds the folders of your agents, the desktop app asks you before it starts empty. A server does not ask:
  it writes a line to its log. On a joined server, the server must also be on the new version.
