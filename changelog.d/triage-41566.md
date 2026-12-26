### Fixed

- An agent can again type text with line breaks in an editor that a website shows in a frame inside another
  frame, such as the code editor of an online store. Since 0.96.0, the typing stopped with "No frame for
  given id found" and the editor stayed empty. The agent now also sees the fields of these inner frames. On
  a joined server, the server must also be on the new version.
