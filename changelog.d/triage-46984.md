### Fixed

- When Gemini starts without OpenBot's tools on a busy computer, OpenBot now opens the chat up to three more times
  before it sends the message. If the tools still do not load, the message does not start and no work is done. Before,
  the agent could do part of the work, and then the run failed.
