### Fixed

- Stop a request for a silent video before it spends credits when the chosen OpenBot credits model
  always adds sound. Before, the agent got a video with sound and no warning. Now the agent is told
  to choose a model that can turn off the sound, and a silent request with no model named skips such
  models. Update the server too, when your agent runs on a joined server.
