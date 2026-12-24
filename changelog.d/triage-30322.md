### Fixed

- While a provider change waits for the current turn, OpenBot now refuses Workspace only when the
  new provider cannot use it on this computer, and tells you why. Before, the phone app saved the
  access change, and at the end of the turn the waiting provider change was removed.
