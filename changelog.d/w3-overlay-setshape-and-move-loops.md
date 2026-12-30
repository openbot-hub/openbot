### Fixed

- Stop high CPU use from the Agent Dock, Dynamic Island, and Read Aloud overlay windows. Before,
  displays with fractional scaling and tiling window managers could trap the dock and island in a
  repeated window-move loop, and repeated shape updates made the app redraw window hit areas too
  often during scrolling, streaming, and seat changes.
