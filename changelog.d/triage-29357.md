### Fixed

- A Claude agent with Workspace only access can use your saved SSH keys and cloud logins again, for
  example for `git push` over SSH. Claude Code 2.1.341 and later hid them from the agent's commands, so
  the push failed with "Permission denied (publickey)". Commands still cannot write outside the agent's
  folders, and they cannot read Claude's own sign-in files. The Permissions page of the agent now says
  that commands can read these logins. For an agent on a joined server, the server must also be on the
  new version.
