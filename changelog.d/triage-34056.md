### Fixed

- When Claude gives a reset date for an API key spending limit, OpenBot now stays on the backup
  model until that date. Previously, it could switch back to the blocked model every 10 minutes.
