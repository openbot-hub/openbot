### Fixed

- A chat with a Gemini agent no longer shows messages with only `<USER_REQUEST>` or `</USER_REQUEST>` while the agent
  waits for a background command. Before, Gemini could write these tags itself, and the chat showed them on the desktop,
  in the web app and on the phone. On a joined server, the server must also be on the new version. The phone app needs
  no update.
