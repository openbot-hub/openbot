### Changed

- Agents now finish routines and workflow steps on their own. They do not ask you to decide or stop
  because a detail is missing: they choose an option, say what they chose, and use a placeholder for a
  fact that they do not have. They still do not do things that need your approval. When you want an agent
  to ask you, say so in the task.
- When the task of a workflow agent step tells the agent to ask you, the step now waits for your answer.
  Answer the card minutes or hours later, and the run continues with your answer. Before, the step ended
  after 10 minutes, or after about 3 minutes with Antigravity, your answer went to the chat as a loose
  message, and you had to retry the step. When you write in the chat instead of answering the card, or
  OpenBot restarts, the step fails and tells you to run it again, so the next step does not run without
  your answer. Use Stop to end a run that waits. On a joined server, the server must also be on the new
  version.
