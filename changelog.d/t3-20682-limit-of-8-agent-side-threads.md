### Changed

- "Parallel threads per agent" in Server Settings now also sets how many unfinished threads an agent
  can start by itself. Before, an agent always stopped at 8, also when you chose a higher value. The
  limit is still 8 when you choose 8 or less. A server must also be on this version.
