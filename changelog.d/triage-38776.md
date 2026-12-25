### Fixed

- When a request to a server fails because of a fault on that server, the server's `main.log` now has the route, the status and the error. Before, the error went only to the console output, so the log files did not show why the request failed. On a joined server, the server must be on the new version.
