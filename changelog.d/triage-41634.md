### Fixed

- When the program of a provider such as ChatGPT was removed while OpenBot was open, an agent could still
  move to that provider, and its next message then failed. OpenBot now refuses the change, says that the
  provider is not downloaded, and the agent keeps its model. A joined server must be on the new version.
