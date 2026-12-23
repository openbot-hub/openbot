### Fixed

- When an agent asks for your approval, or for something that only you can do, it now waits for your answer,
  also when its plan has open steps. Before, OpenBot could start the agent again by itself and then say that
  the agent stopped with open steps in its plan. On a joined server, the server must also be on the new
  version.
