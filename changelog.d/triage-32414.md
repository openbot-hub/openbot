### Fixed

- On Windows, the Computer Use driver no longer stops when an agent's session ends after a time with no Computer Use work. Before, Windows recorded a crash of `cua-driver.exe`, and other agents could lose Computer Use until the driver started again. For agents on a server, the server must also be on this version.
