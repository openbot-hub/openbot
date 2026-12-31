### Fixed

- Claude agents can use large files from connected apps again, such as a scanned PDF from Google Drive. The complete
  file goes to the agent as a saved file. Before, since 0.98.0, OpenBot split it into parts in the chat or refused it,
  so the agent could not open it. For an agent on a server, the server must also be on the new version.
