### Fixed

- Agents can configure native schedules on servers and external systems (such as `cron`, `systemd`,
  or Proxmox) when you ask them to. Before, agents could refuse because the scheduling rule did not
  separate OpenBot agent routines from external system schedules. On a joined server, the server
  must also be on the new version.
