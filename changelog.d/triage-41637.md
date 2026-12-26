### Fixed

- Turn a provider on or off while another provider still starts. Before, a provider that started slowly
  held all other provider switches: they stayed as they were, and on a joined server the app then said
  that the request took too long. The server must be on the new version.
