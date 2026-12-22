### Fixed

- Show Dashboard pages correctly when their data has a field named "key" or "keys". Before, OpenBot
  replaced each of these values with "[redacted]", so pictures and lists on the page could break, and
  an agent could not save such a page. Pages that you already have work again. If such a page is
  public, ask its agent to publish it again to update the public copy. On a joined server, the server
  must also be on the new version.
