### Fixed

- Show auto-answer timers, vault fill, location, and health actions on interactive cards in the desktop app on joined servers. Before, those fields were dropped on joined servers.
- Allow view-only members on joined servers to read pinned messages and open pinned threads, block view-only members from changing shared sidebar folders or channel one-time routines when they cannot chat with the lead agent, and refuse channel message deletion for hidden channels. Before, view-only members got an error when reading pins and could modify those sidebar folders and channel routines.
- Cancel active remote MCP server sign-in flows from both the desktop app and the web client. Before, cancelling left the relayed sign-in running and failed with an error on hosts without host-tab sign-in.
- Export backups in chunks from the web client on hosts that support chunked transfers without full-copy export. Before, the web client fell back to a single-response export and failed on larger backups.
