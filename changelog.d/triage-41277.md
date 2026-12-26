### Fixed

- OpenBot keeps working when a folder that you added to an agent or a channel does not answer, such as a
  folder on a network drive. Before, a few checks of that folder stopped all file work, and OpenBot could
  not quit normally. Now the agent starts without the folder after 10 seconds and uses it again when it
  answers.
