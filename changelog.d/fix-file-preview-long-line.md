### Fixed

- The file preview no longer stops the window when a file has a very long line in which the font
  changes often, such as a JSON file on one line with Chinese keys. Before, the window could stop,
  load again and open the same file again. Code in the chat has the same correction.
