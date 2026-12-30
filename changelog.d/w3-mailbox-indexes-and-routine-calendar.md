### Fixed

- Stop multi-second desktop stalls on hosts with large agent message histories. Before, checking
  whether an agent waited for a teammate scanned every saved delivery, and startup copied the full
  message and delivery tables in memory.
- Keep the Schedule calendar responsive when routines run every few minutes. Before, repeated
  timezone formatting and uncoalesced background reloads could freeze the calendar view.
