### Fixed

- When an app that an agent uses asks you a question (for example "Change the labels of 1 thread?", or a sign-in link) and you do not answer it in 10 minutes, the question now shows that it expired, and the agent gets "no answer" and continues. Before, the question stayed open and the agent showed "Waiting for your answer" for hours, and a late answer could fail. A question with a password field, and a request to allow a tool or to connect a ChatGPT app again, still wait for your answer. To do the action later, ask the agent again. On a joined server, the server must also be on the new version.
- Codex agents: when Codex ends a question from an app before you answer it, the question now closes at once. Before, it stayed open and the agent kept waiting.
