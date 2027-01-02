### Fixed

- On a Mac, show the same free disk space as Finder. Before, OpenBot did not count the space that
  macOS can free when it needs it, so the Usage page and Server settings > Storage could show only a
  few GB free while Finder showed hundreds of GB. Imports and transfers now also use this value.
  Update the server too, when the server runs on a Mac.
