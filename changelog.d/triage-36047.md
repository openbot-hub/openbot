### Fixed

- When your ChatGPT workspace has no credits and every backup model is at its limit or failed a short
  time ago, the request now waits and continues by itself on the first backup model that is ready. It
  keeps the work that it finished. Before, the request failed and the agent stayed idle until you sent
  a new message. The chat now says that the request waits. If you add credits, send a message to
  continue at once. On a joined server, the server must also be on this version.
