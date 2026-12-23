### Fixed

- On a server with a timezone such as Asia/Calcutta, Asia/Saigon or Europe/Kiev in Server Settings, the
  commands and Python scripts of agents used UTC. They now use the time of that zone. The server must be on
  the new version. A server in Docker must use the new image.
