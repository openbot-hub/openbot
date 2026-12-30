### Fixed

- On a Mac, an Xcode 27 build that a **Workspace only** agent starts no longer stops at Swift macros
  such as `@State` and `@Observable`. Before, it stopped with "swift-plugin-server produced malformed
  response". The agent can also read Xcode test results now. Before, `xcresulttool` had no permission
  to save in the "TestReport" folder. Claude and ChatGPT agents do not have these fixes yet, and a
  project with Swift packages can still stop when Xcode reads the packages.
