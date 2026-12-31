### Fixed

- When OpenBot cannot read the version of the Gemini server in `OPENBOT_ANTIGRAVITY_PATH`, such as an
  old Antigravity CLI, the error now names the variable. It tells you to set it to a working
  Antigravity CLI 1.5.3 or later, or to remove it. Before, it said only that the version cannot be
  read, and Download was not available while the variable was set (#8161).
