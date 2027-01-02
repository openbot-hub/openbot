### Fixed

- A channel chat that is open in the agent dock now stays usable while agents write. Before, updates could pile up
  faster than the dock could draw them, and the chat could freeze for a long time, also after the agents were done.
  The dock now goes straight to the newest update, does not draw unchanged messages again, and asks for the channel
  less often.
