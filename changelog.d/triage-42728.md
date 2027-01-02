### Fixed

- OpenBot no longer fills the disk with copies of the Gemini folder (`openbot-acp.copying` folders in `.gemini`). On a
  Mac, the copy now shares its disk space with the original folder, so it uses almost no extra space. On other computers,
  OpenBot makes the copy only when the disk has enough free space, and two open OpenBot apps no longer make a copy each.
  Your Gemini chats and sign-in stay as they are. On a joined server, the server must also be on this version.
