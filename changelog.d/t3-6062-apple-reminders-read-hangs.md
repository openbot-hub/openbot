### Fixed

- Apple apps: agents can read long lists in Reminders. Before, a list with many completed reminders could take 30 minutes
  and then fail. The Mac that runs OpenBot needs this version.
- Apple apps: when Calendar or Reminders does not answer a read, the agent now stops after at most 10 minutes (5 minutes
  or less with Codex, Gemini and Devin) and tells you what to check, such as the Calendars access of OpenBot on the Mac.
  Before, the read could wait much longer or end with no clear cause.

### Changed

- Apple apps: macOS asks once for Contacts access the first time an agent uses your contacts. If you refuse, turn OpenBot on
  in System Settings › Privacy & Security › Contacts.
