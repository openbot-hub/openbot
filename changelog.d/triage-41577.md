### Fixed

- An app that uses the public address of **MCP access** now gets its reply when OpenBot loses its
  connection for some seconds. Before, each request in that time failed with an HTTP 503 error, also
  while OpenBot was open.
- When OpenBot has a request from a connected app and the connection is lost before the reply, the app
  now gets the message to check the result first. Before, it got the same error as for a closed app, and
  a new try could do the work twice.
