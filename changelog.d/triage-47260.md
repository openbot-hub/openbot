### Fixed

- An answer that an outside app reads from OpenBot keeps its format when it shows a header such as `Authorization: Bearer`
  as code. Before, OpenBot hid the closing code mark together with the value, and the rest of the line looked broken.
  Passwords and keys stay hidden. For an agent on a server, the server must also be on this version.
