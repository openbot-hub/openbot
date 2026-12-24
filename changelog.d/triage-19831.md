### Fixed

- With OpenCode 2.4, the version that comes with OpenBot, agents that start at the same time no longer
  wait for each other to connect to the same app server. Before, with many apps at one address, or with
  one app that did not answer, a message could wait for minutes and then fail with "OpenCode did not
  open this chat in time". For agents on a server, update OpenBot on that server to get this fix.
