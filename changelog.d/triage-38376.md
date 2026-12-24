### Fixed

- Claude agents on macOS and Linux can now use an MCP server that your company's Claude policy allows by
  its exact command, such as `npx`. OpenBot now gives Claude the command as you saved it. Before, it gave
  the full path, so Claude blocked the server, and a rule that denies `npx` did not match. If your policy
  lists the full path, enter the full path as the command of the server. Rules for an exact command still
  do not match Marketplace apps that start with `npx` and servers with a working directory.
