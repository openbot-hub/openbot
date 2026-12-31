### Fixed

- When an OpenCode agent waits too long for an app and OpenBot ends the turn, the notice now names the app
  tool that did not answer, for example "Using “list-reminders” in apple-apps…". Before, the notice said only
  "Working through the next tool-assisted step…", so you did not know which app to check. Update the server
  too, when your agent runs on a joined server.
