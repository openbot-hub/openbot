### Fixed

- Tool servers that you added to your own Gemini (Antigravity) settings now start in the folder of the agent that uses
  them. Before, on a Mac they started in the root folder of the disk, so a server such as Firebase searched the whole
  disk, used several GB of memory and gave no tools. A server saved with a path that starts from your home folder now
  needs the full path. On a joined server, that server must also be on the new version.
