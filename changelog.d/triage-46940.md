### Fixed

- When OpenBot cannot reach a provider for a moment as it starts, it now checks the added accounts of that provider again
  by itself. Before, such an account stayed out of **Pool accounts** until you refreshed the usage, woke the computer or
  restarted OpenBot, so agents moved to your other accounts.
