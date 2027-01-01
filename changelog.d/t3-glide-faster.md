### Fixed

- Glide now stops less often with an error. When it plans a step that it must not do, such as a click in a
  terminal or a password manager, it looks at the screen again and tells you the step to do. Before, the
  request failed.
- When you speak again while Glide prepares an answer, Glide keeps its connection to the model ready. Before, the
  next answer had to wait for a new connection.
- Glide waits longer for a slow first answer from Gemini before it tries again.
- Computer Use and Glide now use a newer desktop driver. On a Mac, fewer screenshots stop, and a screen that is
  not locked no longer counts as locked. On Windows, the first click in a menu that you open again works, and
  windows without a title show in the window list.
