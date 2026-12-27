### Fixed

- Let an agent finish a request that needs several workflow runs, such as "change the workflow and run
  all tests". Before, the agent stopped after the first run and you had to send a new message for each
  next run. One request can start at most 10 runs. On a server, the server must also be on the new
  version.
