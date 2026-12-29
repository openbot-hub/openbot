### Added

- Routine check scripts now pass their redacted output (up to 8,000 characters) to the routine run
  that they wake, and include the failure reason and error details when a script fails. Agents are
  guided to reuse scripts in their `scripts` folder so recurring routines run faster and use less
  account usage. On a joined server, the server must also be on the new version.
