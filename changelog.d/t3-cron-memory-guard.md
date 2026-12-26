### Fixed

- A cron job or another program that uses too much memory on a cloud server no longer stops OpenBot.
  The server now stops that program. All cron jobs together can use at most half of the server's
  memory. The server must be on this version.
