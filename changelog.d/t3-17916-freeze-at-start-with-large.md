### Fixed

- The first start after an update no longer freezes for a long time with a large database. Before,
  the app did not respond while an update of the database read a cold disk. OpenBot now reads the
  database first in a separate process, and the "Checking the database" window shows if this takes
  more than a second. A database that does not fit in the free memory does not get this faster read.
  Update the server to get this on a server.
