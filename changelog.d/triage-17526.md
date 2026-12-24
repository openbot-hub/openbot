### Fixed

- An agent can now run an OpenBot tool that needs no input, such as reading its own profile, by its name
  only. Before, OpenCode and some custom agents refused the call before it got to OpenBot, and the agent
  sent the same call again many times. For an agent on a joined server, the server must also be on the new
  version.
