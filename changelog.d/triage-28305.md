### Fixed

- A Claude agent that answers a teammate with the wrong tool now learns how to reach it. Before, the
  agent sometimes used a Claude Code tool that reaches only its own subagents, and got only "No agent
  named ... is reachable". The reply did not get to the teammate as a reply, and the agent wrote its
  status to a file. Now OpenBot tells the agent to send the reply with the OpenBot message tool. On a
  joined server, the server must also be on the new version.
