### Fixed

- When a page cannot open in the agent browser, the tab now says so: it names the site, gives the reason in
  plain words, and has a **Reload page** button. Before, the tab was blank, and a reload showed only "Could not
  reload the browser tab." with an error code. For a page on a joined server, the server must also be on this
  version.
- **Reload page** now opens a web app that works offline when its site cannot be reached. Before, the reload
  failed, although the same address opened in a new tab.
