### Changed

- Usage reports and provider plan quota checks now load faster and send fewer repeat requests while you use the app.
  Unrelated chat and background database writes no longer clear cached usage reports, and slow provider quota checks no
  longer hold up cached readings from other providers. On a joined server, the server must also be on the new version.
