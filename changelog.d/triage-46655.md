### Fixed

- OpenCode agents can search the web again in more setups. Before, each search could fail with "Web search cancelled"
  when your OpenCode config file had a byte order mark or a field of the wrong type, or when it named a search service
  that has no key. OpenCode now uses one of its other search services until that key is back. `"websearch": false` still
  turns web search off. On a joined server, update the server too.
