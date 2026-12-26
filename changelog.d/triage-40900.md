### Fixed

- Let an agent finish when a tool refuses a part of your request and you ruled out the other ways to do it, such
  as a Git branch that only a forced deletion removes. Before, OpenBot could tell the agent to try again. The
  agent then sometimes worked around your limits, or the chat said that it stopped before the request was done.
