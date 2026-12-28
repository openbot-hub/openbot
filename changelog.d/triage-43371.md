### Fixed

- An agent can now save a Dashboard page that uses the standard browser setting `credentials: "omit"`,
  `"same-origin"` or `"include"` to load data. Before, OpenBot refused the page because it took the
  setting for a secret. For an agent on a server, the server must also be on the new version.
