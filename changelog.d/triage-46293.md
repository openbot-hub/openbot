### Fixed

- Muse agents with Full access now get a local MCP server that has a working directory. Before, the connection
  test of the server passed, but Muse did not get its tools. If the directory is missing, OpenBot now tells you
  that the server did not start. On a server, this needs the new version on the server.
