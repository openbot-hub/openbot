### Fixed

- An MCP server that you added with `docker run` no longer leaves its container running after a chat
  ends or after **Test connection**. Before, each session could leave one more container, which used
  more and more memory. OpenBot now starts these containers with `--init`. If an image must not have
  it, add `--init=false` to the arguments. Containers that already run stay: stop them once in
  Docker. On a joined server, the server must also be on the new version.
