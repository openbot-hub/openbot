### Fixed

- Stop now stops an agent step of a workflow that runs in a separate thread while an agent on another
  provider runs a step of the same workflow. Before, the step could continue after Stop. The Usage page
  also shows the tokens of these steps under the model that did the work. Usage that is already saved
  does not change. A joined server must be on this version.
