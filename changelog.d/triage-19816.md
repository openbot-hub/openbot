### Fixed

- OpenCode now starts on OpenBot's own copy when an installed OpenCode with the same or a newer
  version does not start, for example a broken launcher on the PATH. Before, OpenBot tried only the
  installed OpenCode, and OpenCode stayed off. Settings > Providers > OpenCode now always offers the
  other copy: "Use installed version" or "Use OpenBot's version". On a joined server, the server must also be on the new version.
