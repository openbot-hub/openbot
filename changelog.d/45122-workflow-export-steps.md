### Fixed

- When a workflow cannot be exported because of a possible secret, the warning now has a **Show steps** button. It
  selects all steps with a match and moves the canvas to them. The warning also says what to look for, such as a value
  after the word "token", and stays open while you fix the steps. Before, it repeated the same step type, such as
  "Agent (Task)". On a joined server, the server must also be on the new version to say what to look for.
