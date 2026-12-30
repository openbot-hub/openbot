### Fixed

- Start a workflow for each new email, also when the mail server shows the email late or the
  connection fails for a short time. Before, OpenBot tried to read the email one time, and then the
  workflow did not start and showed nothing. On a server, this needs the new version on the server.
