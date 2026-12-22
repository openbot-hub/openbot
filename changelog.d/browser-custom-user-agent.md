### Added

- Agents can give one browser tab its own User-Agent, such as a phone browser's, with the
  `userAgent` option of `set_environment`, so a site shows the page that it shows that browser.
  The tab sends no desktop client hints while it has one. `userAgent: null` returns the tab to the
  default identity. Other tabs keep the default identity.
- You can set a browser tab's User-Agent yourself: open the page menu and choose "User-Agent…",
  then pick Default, iPhone Safari, Android Chrome, Desktop Chrome or Custom. The page reloads with
  the new User-Agent. On a joined server this also works in the web client; the server must also be
  on the new version.
