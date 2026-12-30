### Fixed

- Stop chat scroll restoration from pulling the view back up after you scroll. When you open a chat
  with a saved reading position and scroll immediately, your scroll now takes over at once.

### Changed

- Scroll long chats, switch windows, and resize conversation headers more smoothly in the desktop
  and web apps. Reading-place lookups, startup splash snapshots, custom server logos, and header
  tab layout now avoid repeated layout reads and redundant canvas redraws, with no change to how
  the interface looks.
