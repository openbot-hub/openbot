### Fixed

- Let a Gemini agent wait up to 4 hours for a command, such as a long test run, in threads, routines, channels and
  requests from other agents. Before, OpenBot stopped the command after 30 minutes and the work failed, also when
  the command still ran. If the agent runs on a server, update the server too.
