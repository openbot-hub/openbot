### Fixed

- App Studio now tests an app at the full size that the agent asks for, also when that size is larger than the
  screen. Before, a phone-size test on a server or a small screen ran in a shorter window, but its picture had
  the full height. The clicks of the agent then missed, and a good button looked broken. On a joined server,
  the server must also be on the new version.
