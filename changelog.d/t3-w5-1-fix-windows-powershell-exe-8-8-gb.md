### Fixed

- On Windows, the background helper that watches selected text for Read selected text aloud now uses much less memory
  and CPU, stops while idle, and restarts cleanly on its own. Before, the helper process could grow to gigabytes of
  memory and stay busy during continuous mouse movement and typing.
