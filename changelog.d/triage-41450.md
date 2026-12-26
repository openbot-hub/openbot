### Fixed

- A Gemini agent now continues its work when Gemini refuses the chat as too large in the middle of a
  task, for example because of many images. OpenBot starts a new session with the chat history and the
  completed steps, and the agent continues from there one time. Before, the task stopped with "This
  chat became too large to send to the model", and after "Try again" the agent did not know which
  steps were already done. On a joined server, the server must also have this version.
