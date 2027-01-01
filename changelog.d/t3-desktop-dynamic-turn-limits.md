### Changed

- On a desktop computer, the automatic "Threads at the same time" limit now follows the memory of the computer, for
  example 16 threads with 16 GB. Before, there was no limit. A limit that you chose, also "Unlimited", stays the same.
- When many agents start at once on a desktop computer, OpenBot starts up to four, checks the memory, and then starts
  the next ones. Your own messages do not wait for this check.

### Fixed

- On a Linux desktop, OpenBot now holds new work when the memory is almost full, as on Mac and Windows.
