### Changed

- Start the desktop app faster and keep the interface responsive during heavy database writes. OpenBot now closes the database cleanly on OS logout and reboot, opens the search worker connection only when needed, skips unnecessary full-database read-ahead scans during small schema updates, recovers large write-ahead logs off the main thread, keeps background WAL checkpoints off the main thread, and verifies installed provider runtimes in the background after startup.
