### Fixed

- On Linux, a logout more than a minute after OpenBot opened no longer makes OpenBot slow. Before,
  OpenBot could save the end of the session as a graphics failure and then draw its window without the
  graphics card at each start. If OpenBot is already slow for this reason, quit it, remove
  `~/.config/OpenBot/gpu-crash.json` and open it again.
