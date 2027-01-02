### Fixed

- Send each GitHub change of an agent only once when the connection to GitHub is lost before the
  answer. Before, OpenBot could send the change again without a message, and a push could make a
  second, empty commit. The agent now checks GitHub before it repeats a change.
