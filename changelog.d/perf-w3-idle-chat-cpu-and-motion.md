### Fixed

- Stop background animations and timers from using high CPU while a chat is idle or after you turn
  off motion settings in Appearance. Before, collapsed thread tabs and sidebar sections kept
  running hidden status animations, rest mode and the Appearance motion switches missed several
  continuous animations and animated chat backdrops, avatars animated above 60 FPS, and activity
  and logo timers kept ticking in hidden windows.
