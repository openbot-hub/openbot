### Fixed

- An agent can start a background task on another connected account of a provider, such as a second Claude account.
  Before, the task failed when the first account was signed out or did not have the model, unless **Pool accounts** was
  on. When the first account cannot run the model, the agent now also learns which connected accounts can.
