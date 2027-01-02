### Fixed

- See why the 1Password setup does not continue after "Turn on the CLI integration". The step now says
  if 1Password is not running, has no account, or does not accept the 1Password CLI on this computer.
  Before, it always asked you to turn on a setting, also when the setting was on. On Linux, the page
  also says to install the CLI from 1Password.
- OpenBot now uses a 1Password CLI that the 1Password app accepts when more than one is installed.
