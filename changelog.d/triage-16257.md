### Fixed

- **Refresh usage** in the usage panel now asks the provider for new numbers when the last ones are more than a minute old. Before, the button could show the same numbers for up to 4 minutes, so the Claude 5-hour limit did not match Claude's own screen. If the usage cannot be read, OpenBot now says so and keeps the last numbers. On a joined server, the server must also be on the new version.
