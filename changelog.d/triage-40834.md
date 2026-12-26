### Fixed

- A Claude agent no longer waits up to a minute to answer when one of its MCP servers does not respond, for example
  because it runs on a computer that is asleep. The first message now waits 5 seconds at most, and the server continues
  to connect in the background. A server that starts slowly can thus miss the start of a reply, and the agent can use
  its tools when it is ready. OpenBot still tells you when a server could not start. On a joined server, that server must
  also be on the new version.
