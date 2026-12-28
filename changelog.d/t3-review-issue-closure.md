### Fixed

- Ordinary numbers, dates, prices and words no longer show as `[redacted]` because a saved password or
  API key has only 1 to 3 characters. OpenBot now hides only saved values of 4 characters or more. On a
  joined server, update the server too.
- An agent gets the full result of a tool when a number in it is the same as a saved PIN. Before, OpenBot
  could hide the whole result.
