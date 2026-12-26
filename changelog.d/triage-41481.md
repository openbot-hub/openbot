### Fixed

- Dashboard cards and phone widgets on Windows now show Chinese and other non-English text correctly
  when a PowerShell command updates them. When a command uses a program, a script or a file, and its
  text cannot be read, the card keeps its last text and shows that the update failed. The agent then
  gets the steps to repair the command. Before, OpenBot saved unreadable characters with no warning.
