### Fixed

- On a Mac, an agent no longer sends a click or key in the foreground when the window that it uses is on
  another desktop (Space). Before, the click could go to a different app on the desktop that you see, and the
  agent was told that it worked. The agent now tries to show the window one time, and then asks you to open
  that desktop. The Mac that the agent controls must be on the new version.
