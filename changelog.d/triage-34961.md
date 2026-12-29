### Fixed

- Fit the Dynamic Island to the real notch of a MacBook. Before, OpenBot guessed the notch size from the
  screen size, so on some MacBook models and screen scales the island was wider than the notch,
  covered the menu bar icons next to it, and hung down over the window below.

### Changed

- On a MacBook screen with a notch, set Settings > Dynamic Island > Size > Width to the smallest value
  to keep the island inside the notch, also while an agent works or a message waits. The island
  then shows the status only when you open it, so the menu bar icons next to the notch stay free.
  Before, the smallest width still covered these icons. Only the smallest value changes; other widths
  look as before.
