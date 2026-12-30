### Fixed

- Wait for the earlier OpenBot process to exit before a Linux AppImage update opens the new version, and keep safe
  launcher options across the restart. Before, the new AppImage could open while the earlier instance was still closing
  and show a blank window until you restarted OpenBot by hand.
