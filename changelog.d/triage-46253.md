### Fixed

- Show the verification token when you set up a Notion webhook for a routine. Before, Notion reported
  that it could not send the token (status 401), and the "Verify Notion webhook" window waited until
  it timed out. On a server, this needs the new version on the server.
