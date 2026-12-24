### Fixed

- Agents can write Dashboard pages again when a saved password or key has only 1 or 2 characters.
  Before, OpenBot refused almost every page, because it hid each word or number that contained that
  character. Pages that showed `[redacted]` for this reason show their text again. OpenBot does not
  hide a saved value this short in a Dashboard page, also when you publish the page. To change a
  public page, publish it again. On a joined server, the server must also be on this version.
