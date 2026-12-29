### Fixed

- An agent with backup models no longer moves to a backup account when this computer loses its
  internet connection. Before, a short outage could move agents to a paid API account, and long
  tasks stayed there after the connection came back. Now the agent shows that the computer is
  offline and runs the message again on its own model when the connection comes back. A backup that
  can work without the internet, such as a model in Ollama, still takes over. If you use a joined
  server, update the server too.
