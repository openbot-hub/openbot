### Fixed

- Stop the Workflow chat from sending requests to your other agents. Before, it could ask an agent
  for work, but the agent could not send its answer back, so the agent showed the error "No agent
  has the id openbot-workflow-builder" and the Workflow chat never got the answer. Now the Workflow
  chat tells you to ask one of your agents. Update the server too, when you use workflows on a
  joined server.
