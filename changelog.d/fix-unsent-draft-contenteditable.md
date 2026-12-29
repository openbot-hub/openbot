### Fixed

- Browser tabs with unsent drafts in rich text editors (such as Instagram messages) now stay loaded
  while idle. Before, editors that cancel `beforeinput` and update their own text never fired a
  trusted `input` event, so the tab could unload and lose the draft. On a joined server, the server
  must also be on the new version.
