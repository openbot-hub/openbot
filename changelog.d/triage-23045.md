### Fixed

- A workflow step after a condition now waits for that condition when a prompt or an asset also
  feeds it. Before, the step started on each run, also when the condition took the other branch.
  Connect "Yes" or "No" to each step that must wait: a step with no line from the condition does not
  wait for it. To run a step on both branches, connect both. The server must also be on this version.
