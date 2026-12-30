### Fixed

- When a local page (`localhost` or `127.0.0.1`) does not open in your own Chrome, your agent now tells you the possible
  causes: Chrome runs on a different computer than the agent, or the local server does not answer. It then offers to
  open the page in the OpenBot browser. Before, OpenBot told the agent that the page had opened, and the agent did not
  know how to continue. On a joined server, the server must also be on the new version.
