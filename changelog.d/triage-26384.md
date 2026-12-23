### Fixed

- On the COSMIC desktop, the agent dock and the Dynamic Island no longer show as large black windows
  with a border. COSMIC cannot show these windows above other apps, so OpenBot does not start again
  on XWayland for them. The agent dock shows in the OpenBot window, and the Dynamic Island does not
  show, as on niri.
- On Linux desktops that cannot show the agent dock or the Dynamic Island above other apps, such as
  COSMIC and niri, Settings no longer says "Restart needed". A restart did not help there.
