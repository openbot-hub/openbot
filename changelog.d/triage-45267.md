### Fixed

- Keep the internal text `[[no-update]]` out of a chat. OpenBot hid this text when an agent had nothing
  to add, but later showed it as a message, for example after a restart. OpenBot also no longer sends
  this text to a teammate as a result. Texts that a chat already shows stay there. On a joined server,
  the server must also be on the new version.
