### Fixed

- An agent can no longer change or delete every row of a shared table with one `UPDATE` or `DELETE`
  that has no `WHERE` clause. Before, `execute_data` ran that statement and rewrote every row. To
  change every row on purpose, write `WHERE 1=1`. On a joined server, the server must also be on the
  new version.
