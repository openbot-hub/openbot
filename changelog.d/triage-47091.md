### Fixed

- Let a Gemini agent wait up to 4 hours when it sets a timer, for example to look at a long job later. Before,
  OpenBot ended the work as failed after 30 minutes and also stopped the job. If the agent runs on a server,
  update the server too.
