### Fixed

- Local scripts no longer shows or uses the Workflow builder. Before, when the Local scripts default
  was On, `openbot-cli list` showed the Workflow builder and scripts could send it commands, but
  Server Settings > Agent defaults did not show it, so you could not turn it off. Update the server
  too, when you use Local scripts on a joined server.
