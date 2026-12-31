### Fixed

- Keep Gmail, Google Calendar and the other Google apps signed in when OpenBot cannot renew the
  sign-in for a short time. Before, the app asked you to sign in again although the sign-in was still
  saved, and a scheduled routine could stop. Now the agent learns that the sign-in is kept and that it
  can try again. On a server, this needs the new version on the server.
