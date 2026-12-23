### Fixed

- Turn a provider off in Settings > Providers while OpenBot checks it. The check stops at once. Before,
  the switch stayed on until the check ended.
- OpenBot no longer checks a signed-out provider again and again when its own check changes its sign-in
  files. With Hermes Agent, each of these checks could open a page in your browser. For a joined server,
  the server must also be on the new version.
