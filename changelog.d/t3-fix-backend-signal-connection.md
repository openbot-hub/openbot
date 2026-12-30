### Fixed

- Hosted servers now keep memory limits on `/dev/shm` and on pre-reboot `/tmp` memory mounts, and
  reserve memory for the out-of-memory guard and SSH so heavy agent work does not lock up the
  server.
