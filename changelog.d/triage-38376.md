### Fixed

- Claude agents on macOS and Linux can now use an MCP server that your company's Claude policy allows by
  its exact command, such as `npx`. OpenBot now gives Claude the command as you saved it. Before, it gave
  the full path, so Claude blocked the server. A policy that blocks such a command now also applies in
  OpenBot. If your policy lists the full path, enter the full path as the command of the server.
