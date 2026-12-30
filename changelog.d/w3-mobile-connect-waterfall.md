### Changed

- Remote clients connect to a server faster on cold start and after a dropped session. Hosts now answer inline compatibility checks in memory without a local HTTP round trip, and clients no longer wait for an old session end request before starting the next connection.
