### Fixed

- On Linux, "Connect" for Pi now works when `xterm` is not installed: OpenBot opens your default
  terminal or another common terminal that it finds. Before, OpenBot showed an error window with
  "spawn xterm ENOENT". When it finds no terminal, it now tells you how to set up Pi in the app.
