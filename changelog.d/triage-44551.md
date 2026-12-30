### Fixed

- When an agent reads a TikTok video that has captions in one language, it now gets the text of these captions. Before,
  OpenBot did not ask TikTok for them and used the speech recognition model, so a Thai video could give Latin text or no
  words. On a joined server, the server must also be on the new version.
