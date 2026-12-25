### Fixed

- When an agent asked several teammates for replies in separate direct messages, it could resume too early and send the same task twice. It now waits for the remaining replies before it checks whether the request is complete.
