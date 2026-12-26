### Fixed

- Agents with automatic backup models no longer switch again and again to a backup account that is
  still at its usage limit. When the account's usage shows that the limit is still full, OpenBot waits
  until the usage shows room or the limit resets. Before, it tried the account again every few minutes.
