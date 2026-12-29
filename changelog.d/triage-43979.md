### Fixed

- When an agent sends email without asking and the mail server is busy or cannot be reached, OpenBot
  now tries again for up to 2 minutes, or one more time when the agent must get its answer sooner. If
  the email still does not go, the card closes with the reason and the agent continues. Before, the
  card waited for a person with no time limit, and the next runs of a routine were skipped.
