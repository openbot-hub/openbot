### Fixed

- A Mac that joined a server can go to sleep when idle while OpenBot is open. Before, the open
  connection to the server kept the Mac awake for hours, also on battery and with "Keep this computer
  awake" off. The Mac stays awake during a file transfer, a remote desktop session, shared browsing or
  a Google Meet call of an agent, while a phone, a browser or another computer is connected to it, and
  for 5 minutes after that. If routines or agents of this Mac must run while you are away, turn on
  "Keep this computer awake" in Settings > App behavior. No full test on a real Mac was done before this version: if your Mac still
  does not sleep, send us a report. Windows and Linux get this fix in a later version.
